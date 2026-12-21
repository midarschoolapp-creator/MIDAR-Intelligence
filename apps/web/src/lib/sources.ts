/**
 * تشغيل محركات المصادر من الخادم (المرحلة 4):
 * يضمن سجل المصدر، يطبّق سياسته، ينفّذ الجلب، ثم يمرر السجلات لمحرك التحقق والإدخال.
 */

import { and, count, desc, eq, sql } from 'drizzle-orm';
import {
  assertions,
  organizations,
  recordAudit,
  sourceRegistry,
  sourceRuns,
  sources,
  type Database,
} from '@madar/db';
import {
  canonicalGovernorate,
  createHdxAdapter,
  createWikidataAdapter,
  getSourceDefinition,
  ingestRecords,
  SOURCE_REGISTRY,
  waitForRateLimit,
  type DiscoveryQuery,
  type DiscoveryResult,
  type RawRecord,
  type SourceAdapter,
  type SourceDefinition,
} from '@madar/sources';

export class SourceError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
  ) {
    super(message);
    this.name = 'SourceError';
  }
}

export interface RunSummary {
  runId: string;
  adapterId: string;
  governorate: string;
  status: 'succeeded' | 'failed';
  counts: {
    seen: number;
    taken: number;
    created: number;
    merged: number;
    needsReview: number;
    skipped: number;
    assertionsCreated: number;
    assertionsVerified: number;
    conflicts: number;
  };
  coverageNote: string;
}

function adapterFor(def: SourceDefinition): SourceAdapter {
  if (def.id === 'hdx_osm_education') return createHdxAdapter();
  if (def.id === 'wikidata_education') return createWikidataAdapter();
  throw new SourceError('not_runnable', 'هذا المصدر لا يعمل آليًا من الواجهة.', 400);
}

async function ensureRegistryRow(db: Database, tenantId: string, def: SourceDefinition) {
  const [existing] = await db
    .select()
    .from(sourceRegistry)
    .where(and(eq(sourceRegistry.tenantId, tenantId), eq(sourceRegistry.adapterId, def.id)))
    .limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(sourceRegistry)
    .values({
      tenantId,
      adapterId: def.id,
      name: def.name,
      access: def.access,
      url: def.url ?? null,
      termsUrl: def.termsUrl ?? null,
      license: def.license ?? null,
      automatedExtractionAllowed: def.automatedExtractionAllowed,
      checkRobots: def.checkRobots,
      rateLimitPerMinute: def.rateLimitPerMinute,
      baseConfidence: def.baseConfidence,
      enabled: def.enabled,
    })
    .returning();
  return created;
}

async function ensureSourceRow(db: Database, tenantId: string, def: SourceDefinition): Promise<string> {
  const [existing] = await db
    .select({ id: sources.id })
    .from(sources)
    .where(and(eq(sources.tenantId, tenantId), eq(sources.adapterId, def.id)))
    .limit(1);
  if (existing) return existing.id;
  const kind =
    def.access === 'manual_import'
      ? 'manual_import'
      : def.access === 'public_html'
        ? 'public_html'
        : def.access === 'official_file'
          ? 'official_file'
          : 'api';
  const [created] = await db
    .insert(sources)
    .values({
      tenantId,
      adapterId: def.id,
      name: def.name,
      url: def.url ?? null,
      kind,
      termsUrl: def.termsUrl ?? null,
      notes: def.coverageNote,
    })
    .returning({ id: sources.id });
  return created.id;
}

async function executeRun(
  db: Database,
  params: {
    tenantId: string;
    actorId: string;
    def: SourceDefinition;
    query: DiscoveryQuery;
    governorate: string;
    load: () => Promise<DiscoveryResult>;
  },
): Promise<RunSummary> {
  const { tenantId, actorId, def, query, governorate, load } = params;
  const registryRow = await ensureRegistryRow(db, tenantId, def);
  if (!registryRow.enabled || !def.enabled) {
    throw new SourceError('disabled', 'هذا المصدر غير مفعّل. راجع سبب التعطيل في سجل المصادر.', 400);
  }
  if (!registryRow.automatedExtractionAllowed || !def.automatedExtractionAllowed) {
    throw new SourceError('not_allowed', 'شروط هذا المصدر لا تسمح بالاستخراج الآلي.', 403);
  }

  const sourceId = await ensureSourceRow(db, tenantId, def);
  const [run] = await db
    .insert(sourceRuns)
    .values({
      tenantId,
      sourceId,
      adapterId: def.id,
      query: { ...query },
      status: 'running',
      startedAt: new Date(),
    })
    .returning({ id: sourceRuns.id });

  try {
    const result = await load();
    const fetchedAt = new Date();
    const summary = await ingestRecords({
      db,
      tenantId,
      sourceId,
      baseConfidence: def.baseConfidence,
      fetchedAt,
      records: result.records,
    });

    const coverageNote = [result.note, def.coverageNote].filter(Boolean).join(' ');
    const counts = {
      seen: result.seen,
      taken: result.records.length,
      created: summary.created,
      merged: summary.merged,
      needsReview: summary.needsReview,
      skipped: summary.skipped,
      assertionsCreated: summary.assertionsCreated,
      assertionsVerified: summary.assertionsVerified,
      conflicts: summary.conflicts,
    };

    await db
      .update(sourceRuns)
      .set({
        status: 'succeeded',
        recordsSeen: counts.seen,
        recordsTaken: counts.taken,
        recordsCreated: counts.created,
        recordsMatched: counts.merged,
        skipped: counts.skipped,
        assertionsCreated: counts.assertionsCreated,
        assertionsVerified: counts.assertionsVerified,
        conflicts: counts.conflicts,
        needsReview: counts.needsReview,
        finishedAt: fetchedAt,
      })
      .where(eq(sourceRuns.id, run.id));

    await db
      .update(sourceRegistry)
      .set({
        lastRunAt: fetchedAt,
        lastStatus: 'succeeded',
        lastError: null,
        totalRuns: sql`${sourceRegistry.totalRuns} + 1`,
        totalCreated: sql`${sourceRegistry.totalCreated} + ${counts.created}`,
        totalRecords: sql`${sourceRegistry.totalRecords} + ${counts.taken}`,
        updatedAt: fetchedAt,
      })
      .where(eq(sourceRegistry.id, registryRow.id));

    await db
      .update(sources)
      .set({ lastFetchedAt: fetchedAt })
      .where(eq(sources.id, sourceId));

    await recordAudit(db, {
      tenantId,
      actorType: 'user',
      actorId,
      action: 'sources.run',
      entityType: 'source_run',
      entityId: run.id,
      after: { adapterId: def.id, governorate, ...counts },
    });

    return { runId: run.id, adapterId: def.id, governorate, status: 'succeeded', counts, coverageNote };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    await db
      .update(sourceRuns)
      .set({ status: 'failed', error: message.slice(0, 500), finishedAt: new Date() })
      .where(eq(sourceRuns.id, run.id));
    await db
      .update(sourceRegistry)
      .set({ lastRunAt: new Date(), lastStatus: 'failed', lastError: message.slice(0, 500), updatedAt: new Date() })
      .where(eq(sourceRegistry.id, registryRow.id));
    await recordAudit(db, {
      tenantId,
      actorType: 'user',
      actorId,
      action: 'sources.run_failed',
      entityType: 'source_run',
      entityId: run.id,
      after: { adapterId: def.id, governorate, error: message.slice(0, 300) },
    });
    console.error('source_run_failed', def.id, error);
    throw new SourceError('run_failed', 'تعذر إكمال تشغيل المصدر. سُجّلت المحاولة كفاشلة ولم تُضف بيانات ناقصة.', 502);
  }
}

export interface RunSourceInput {
  adapterId: string;
  governorate: string;
  district?: string;
  limit?: number;
}

/** تشغيل محول آلي (HDX أو Wikidata) على نطاق محافظة واحدة. */
export async function runSourceAdapter(
  db: Database,
  tenantId: string,
  actorId: string,
  input: RunSourceInput,
): Promise<RunSummary> {
  const def = getSourceDefinition(input.adapterId);
  if (!def) throw new SourceError('unknown_adapter', 'مصدر غير معروف.', 404);

  const governorate = canonicalGovernorate(input.governorate);
  if (!governorate) {
    throw new SourceError('bad_governorate', 'اختر محافظة يمنية من القائمة.', 400);
  }
  const limit = Math.min(Math.max(Math.trunc(input.limit ?? 50), 1), 200);
  const query: DiscoveryQuery = {
    country: 'YE',
    governorate,
    district: input.district?.trim() || undefined,
    limit,
  };
  const adapter = adapterFor(def);
  if (def.url) {
    await waitForRateLimit(new URL(def.url).host, def.rateLimitPerMinute);
  }

  return executeRun(db, {
    tenantId,
    actorId,
    def,
    query,
    governorate,
    load: () => adapter.discover(query),
  });
}

/** استيراد سجلات من ملف رفع المستخدم (CSV/XLSX) ضمن محافظة واحدة. */
export async function runManualImport(
  db: Database,
  tenantId: string,
  actorId: string,
  input: { records: RawRecord[]; governorate: string },
): Promise<RunSummary> {
  const def = getSourceDefinition('manual_csv_import');
  if (!def) throw new SourceError('unknown_adapter', 'مصدر غير معروف.', 404);
  const governorate = canonicalGovernorate(input.governorate);
  if (!governorate) throw new SourceError('bad_governorate', 'اختر محافظة يمنية من القائمة.', 400);

  const normalized = input.records.map((r) => ({
    ...r,
    governorate: r.governorate ? canonicalGovernorate(r.governorate) ?? r.governorate : governorate,
  }));
  const scoped = normalized.filter((r) => r.governorate === governorate).slice(0, 200);
  if (scoped.length === 0) {
    throw new SourceError('no_rows', 'لا توجد صفوف صالحة باسم مؤسسة في المحافظة المختارة.', 400);
  }
  const skippedOtherGov = normalized.length - normalized.filter((r) => r.governorate === governorate).length;

  const query: DiscoveryQuery = { country: 'YE', governorate, limit: 200 };
  return executeRun(db, {
    tenantId,
    actorId,
    def,
    query,
    governorate,
    load: async () => ({
      records: scoped,
      seen: scoped.length,
      note:
        `استيراد يدوي من ملف رفعه المستخدم: ${scoped.length} صفًا في ${governorate}.` +
        (skippedOtherGov > 0 ? ` استُبعد ${skippedOtherGov} صفًا لمحافظات أخرى (كل تشغيل على محافظة واحدة).` : ''),
    }),
  });
}

export interface SourcesOverview {
  adapters: Array<{
    id: string;
    name: string;
    access: string;
    license: string | null;
    url: string | null;
    termsUrl: string | null;
    enabled: boolean;
    disabledReason?: string;
    coverageNote: string;
    lastStatus: string | null;
    lastRunAt: Date | null;
    lastError: string | null;
    totalRuns: number;
    totalCreated: number;
    totalRecords: number;
  }>;
  runs: Array<{
    id: string;
    adapterId: string;
    query: Record<string, unknown>;
    status: string;
    recordsSeen: number;
    recordsTaken: number;
    recordsCreated: number;
    recordsMatched: number;
    skipped: number;
    conflicts: number;
    needsReview: number;
    startedAt: Date;
  }>;
  stats: {
    realOrgs: number;
    sampleOrgs: number;
    verified: number;
    unverified: number;
    needsReview: number;
    conflict: number;
  };
}

export async function getSourcesOverview(db: Database, tenantId: string): Promise<SourcesOverview> {
  const registryRows = await db
    .select()
    .from(sourceRegistry)
    .where(eq(sourceRegistry.tenantId, tenantId));
  const registryById = new Map(registryRows.map((r) => [r.adapterId, r]));

  const adapters = SOURCE_REGISTRY.map((def) => {
    const row = registryById.get(def.id);
    return {
      id: def.id,
      name: def.name,
      access: def.access,
      license: def.license ?? null,
      url: def.url ?? null,
      termsUrl: def.termsUrl ?? null,
      enabled: def.enabled && (row ? row.enabled : true),
      disabledReason: def.disabledReason,
      coverageNote: def.coverageNote,
      lastStatus: row?.lastStatus ?? null,
      lastRunAt: row?.lastRunAt ?? null,
      lastError: row?.lastError ?? null,
      totalRuns: row?.totalRuns ?? 0,
      totalCreated: row?.totalCreated ?? 0,
      totalRecords: row?.totalRecords ?? 0,
    };
  });

  const runs = await db
    .select({
      id: sourceRuns.id,
      adapterId: sourceRuns.adapterId,
      query: sourceRuns.query,
      status: sourceRuns.status,
      recordsSeen: sourceRuns.recordsSeen,
      recordsTaken: sourceRuns.recordsTaken,
      recordsCreated: sourceRuns.recordsCreated,
      recordsMatched: sourceRuns.recordsMatched,
      skipped: sourceRuns.skipped,
      conflicts: sourceRuns.conflicts,
      needsReview: sourceRuns.needsReview,
      startedAt: sourceRuns.startedAt,
    })
    .from(sourceRuns)
    .where(eq(sourceRuns.tenantId, tenantId))
    .orderBy(desc(sourceRuns.startedAt))
    .limit(15);

  const [orgCounts] = await db
    .select({
      realOrgs: sql<number>`coalesce(sum(case when ${organizations.isSample} = 0 then 1 else 0 end), 0)`,
      sampleOrgs: sql<number>`coalesce(sum(case when ${organizations.isSample} = 1 then 1 else 0 end), 0)`,
    })
    .from(organizations)
    .where(eq(organizations.tenantId, tenantId));

  const assertionRows = await db
    .select({ status: assertions.status, n: count() })
    .from(assertions)
    .where(eq(assertions.tenantId, tenantId))
    .groupBy(assertions.status);
  const byStatus: Record<string, number> = {};
  for (const r of assertionRows) byStatus[r.status] = Number(r.n);

  return {
    adapters,
    runs: runs.map((r) => ({ ...r, query: (r.query ?? {}) as Record<string, unknown> })),
    stats: {
      realOrgs: Number(orgCounts?.realOrgs ?? 0),
      sampleOrgs: Number(orgCounts?.sampleOrgs ?? 0),
      verified: byStatus.verified ?? 0,
      unverified: byStatus.unverified ?? 0,
      needsReview: byStatus.needs_review ?? 0,
      conflict: byStatus.conflict ?? 0,
    },
  };
}
