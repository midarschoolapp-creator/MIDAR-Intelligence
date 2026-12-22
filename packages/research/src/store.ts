/**
 * حفظ نتائج التحقيق في قاعدة البيانات:
 * - research_runs: حالة كل تحقيق وعدّاداته وأسبابه.
 * - research_sources: كل صفحة جُرّبت ونتيجتها.
 * - contact_evidence: دليل كل معلومة (الرابط والنص والحالة والثقة) مع منع التكرار والتحديث عند التكرار.
 * - contacts: القناة النهائية المعروضة (تُحدَّث ولا تُمحى القيم القديمة).
 */

import { and, asc, desc, eq, isNull, ne } from 'drizzle-orm';
import {
  contactEvidence,
  contacts,
  organizations,
  orgLocations,
  recordAudit,
  researchRuns,
  researchSources,
  type Database,
} from '@madar/db';
import {
  investigateOrganization,
  type InvestigateDeps,
  type InvestigateOptions,
} from './crawl';
import type { ResearchStats, SearchProvider, SearchQueryRecord } from './types';
import { createDefaultSearchProvider } from './search';

export interface RunResearchOptions extends InvestigateOptions {
  /** فتح الصفحات التي تعمل ببرنامج (JavaScript) عبر متصفح Cloudflare */
  renderHtml?: InvestigateDeps['renderHtml'];
  searchProvider?: SearchProvider | null;
  fetchImpl?: typeof fetch;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
  robotsCheck?: InvestigateDeps['robotsCheck'];
  braveApiKey?: string;
  /** السماح بالبحث مرة ثانية عن مؤسسة سبق بحثها (الافتراضي: لا يتكرر البحث). */
  allowRepeat?: boolean;
}

/** أقصى عدد مؤسسات يُبحث عنها في التشغيل المجدول الواحد. */
export const MAX_RESEARCH_BATCH = 5;

/** هل سبق البحث عن هذه المؤسسة؟ (أي تشغيل سابق يمنع التكرار). */
export async function hasPriorResearch(db: Database, tenantId: string, orgId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: researchRuns.id })
    .from(researchRuns)
    .where(and(eq(researchRuns.tenantId, tenantId), eq(researchRuns.orgId, orgId)))
    .limit(1);
  return Boolean(row);
}

export interface RunResearchOutput {
  runId: string;
  orgId: string;
  orgName: string;
  status: string;
  contactsStatus: string;
  summary: string;
  stats: ResearchStats;
  hits: number;
  evidenceCreated: number;
  evidenceUpdated: number;
}

async function persistResearchResult(
  db: Database,
  params: {
    tenantId: string;
    orgId: string;
    runId: string;
    currentWebsite: string | null;
    result: Awaited<ReturnType<typeof investigateOrganization>>;
  },
): Promise<{ evidenceCreated: number; evidenceUpdated: number }> {
  const { tenantId, orgId, runId, currentWebsite, result } = params;
  const nowDate = new Date();

  if (!currentWebsite && result.website) {
    await db
      .update(organizations)
      .set({ website: result.website, updatedAt: nowDate })
      .where(and(eq(organizations.id, orgId), eq(organizations.tenantId, tenantId)));
  }

  let evidenceCreated = 0;
  let evidenceUpdated = 0;

  for (const hit of result.hits) {
    const normalized = hit.channel === 'email' ? hit.normalizedValue.toLowerCase() : hit.normalizedValue;
    const status = hit.status ?? (hit.channel === 'whatsapp' ? 'declared_whatsapp' : 'single_source');

    const [existing] = await db
      .select()
      .from(contactEvidence)
      .where(
        and(
          eq(contactEvidence.tenantId, tenantId),
          eq(contactEvidence.orgId, orgId),
          eq(contactEvidence.channel, hit.channel),
          eq(contactEvidence.normalizedValue, normalized),
        ),
      )
      .limit(1);

    if (existing) {
      const newStatus = existing.status === 'official_verified' ? 'official_verified' : status;
      const better =
        hit.confidence > existing.confidence ||
        (existing.sourceKind === 'search_result' && hit.sourceKind !== 'search_result');
      await db
        .update(contactEvidence)
        .set({
          value: better ? hit.value : existing.value,
          label: hit.label ?? existing.label ?? null,
          sourceKind: better ? hit.sourceKind : existing.sourceKind,
          platform: hit.platform ?? existing.platform ?? null,
          sourceUrl: better ? hit.sourceUrl : existing.sourceUrl,
          pageTitle: (better ? hit.pageTitle : existing.pageTitle) ?? null,
          evidenceText: (better ? hit.evidenceText : existing.evidenceText) ?? null,
          confidence: Math.max(existing.confidence, hit.confidence),
          status: newStatus,
          runId,
          timesSeen: existing.timesSeen + Math.max(1, hit.timesSeen ?? 1),
          lastSeenAt: nowDate,
        })
        .where(eq(contactEvidence.id, existing.id));
      evidenceUpdated += 1;
    } else {
      await db.insert(contactEvidence).values({
        tenantId,
        orgId,
        runId,
        channel: hit.channel,
        value: hit.value,
        normalizedValue: normalized,
        label: hit.label ?? null,
        sourceKind: hit.sourceKind,
        platform: hit.platform ?? null,
        sourceUrl: hit.sourceUrl.slice(0, 900),
        pageTitle: hit.pageTitle ? hit.pageTitle.slice(0, 200) : null,
        evidenceText: hit.evidenceText.slice(0, 300),
        confidence: hit.confidence,
        status,
        timesSeen: Math.max(1, hit.timesSeen ?? 1),
        firstSeenAt: nowDate,
        lastSeenAt: nowDate,
      });
      evidenceCreated += 1;
    }

    const contactChannel = hit.channel;
    const existingRejected =
      existing && existing.reviewStatus === 'rejected';
    if (
      !existingRejected &&
      (contactChannel === 'phone' ||
      contactChannel === 'whatsapp' ||
      contactChannel === 'email' ||
      contactChannel === 'social')
    ) {
      await db
        .insert(contacts)
        .values({
          orgId,
          channel: contactChannel,
          value: normalized.slice(0, 500),
          label: hit.label ?? null,
          isPublic: true,
          sourceId: null,
          confidence: hit.confidence,
          verifiedAt: status === 'official_verified' ? nowDate : null,
        })
        .onConflictDoNothing();
    }
  }

  // سجل المصادر المفحوصة (7 صفوف في كل عبارة حتى لا نتجاوز حد معاملات D1).
  const sourceRows = result.sources.map((s) => ({
    runId,
    tenantId,
    orgId,
    url: (s.finalUrl ?? s.url).slice(0, 900),
    kind: s.kind,
    platform: s.platform ? s.platform.slice(0, 40) : null,
    status: s.status,
    httpStatus: s.httpStatus ?? null,
    title: s.title ? s.title.slice(0, 200) : null,
    depth: s.depth,
    contactHints: s.contactHints,
    error: s.error ? s.error.slice(0, 200) : null,
  }));
  for (let i = 0; i < sourceRows.length; i += 7) {
    await db.insert(researchSources).values(sourceRows.slice(i, i + 7));
  }

  await db
    .update(researchRuns)
    .set({
      status: result.status,
      contactsStatus: result.contactsStatus,
      summary: result.summary.slice(0, 1200),
      queries: result.queries,
      stats: { ...result.stats },
      notes: result.notes,
      provider: result.provider,
      error: null,
      finishedAt: new Date(),
    })
    .where(and(eq(researchRuns.id, runId), eq(researchRuns.tenantId, tenantId)));

  return { evidenceCreated, evidenceUpdated };
}

/** تشغيل تحقيق كامل لمؤسسة واحدة وحفظ نتائجه. يعيد null إن لم توجد المؤسسة. */
export async function runOrganizationResearch(
  db: Database,
  tenantId: string,
  userId: string,
  orgId: string,
  options: RunResearchOptions = {},
): Promise<RunResearchOutput | null> {
  const [org] = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      website: organizations.website,
      isSample: organizations.isSample,
    })
    .from(organizations)
    .where(and(eq(organizations.id, orgId), eq(organizations.tenantId, tenantId)))
    .limit(1);
  if (!org) return null;

  // البحث لا يتكرر: إن كان للمؤسسة تشغيل سابق لا نبدأ تشغيلًا جديدًا.
  if (!options.allowRepeat && (await hasPriorResearch(db, tenantId, orgId))) return null;

  const [loc] = await db
    .select({ governorate: orgLocations.governorate, district: orgLocations.district })
    .from(orgLocations)
    .where(eq(orgLocations.orgId, orgId))
    .limit(1);

  const provider =
    options.searchProvider !== undefined
      ? options.searchProvider
      : createDefaultSearchProvider({
          provider: process.env.SEARCH_PROVIDER,
          serperApiKey: process.env.SERPER_API_KEY,
          tavilyApiKey: process.env.TAVILY_API_KEY,
          braveApiKey: options.braveApiKey ?? process.env.BRAVE_SEARCH_API_KEY,
          googleApiKey: process.env.GOOGLE_CSE_API_KEY,
          googleCseId: process.env.GOOGLE_CSE_ID,
          fetchImpl: options.fetchImpl,
        });

  const [run] = await db
    .insert(researchRuns)
    .values({
      tenantId,
      orgId,
      status: 'running',
      contactsStatus: 'not_completed',
      provider: provider?.name ?? null,
      startedAt: new Date(),
    })
    .returning({ id: researchRuns.id });

  try {
    const result = await investigateOrganization(
      {
        id: org.id,
        name: org.name,
        website: options.websiteOverride ?? org.website,
        governorate: loc?.governorate ?? null,
        district: loc?.district ?? null,
      },
      {
        fetchImpl: options.fetchImpl,
        searchProvider: provider,
        now: options.now,
        wait: options.wait,
        robotsCheck: options.robotsCheck,
        renderHtml: options.renderHtml,
      },
      {
        forceRender: options.forceRender,
        maxRenderedPages: options.maxRenderedPages,
        maxPages: options.maxPages,
        maxSocialPages: options.maxSocialPages,
        maxSearchQueries: options.maxSearchQueries,
        maxSearchResultPages: options.maxSearchResultPages,
        maxDepth: options.maxDepth,
        budgetMs: options.budgetMs,
        pageTimeoutMs: options.pageTimeoutMs,
        websiteOverride: options.websiteOverride,
      },
    );

    const persisted = await persistResearchResult(db, {
      tenantId,
      orgId,
      runId: run.id,
      currentWebsite: org.website,
      result,
    });

    await recordAudit(db, {
      tenantId,
      actorType: 'user',
      actorId: userId,
      action: 'research.run',
      entityType: 'organization',
      entityId: orgId,
      after: {
        runId: run.id,
        status: result.status,
        contactsStatus: result.contactsStatus,
        stats: result.stats,
        evidenceCreated: persisted.evidenceCreated,
        evidenceUpdated: persisted.evidenceUpdated,
      },
    });

    return {
      runId: run.id,
      orgId,
      orgName: org.name,
      status: result.status,
      contactsStatus: result.contactsStatus,
      summary: result.summary,
      stats: result.stats,
      hits: result.hits.length,
      ...persisted,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    await db
      .update(researchRuns)
      .set({
        status: 'failed',
        contactsStatus: 'not_completed',
        error: message.slice(0, 500),
        finishedAt: new Date(),
      })
      .where(and(eq(researchRuns.id, run.id), eq(researchRuns.tenantId, tenantId)));
    throw error;
  }
}

export interface OrgResearchView {
  latestRun: {
    id: string;
    status: string;
    contactsStatus: string;
    summary: string | null;
    provider: string | null;
    error: string | null;
    stats: Record<string, unknown>;
    queries: unknown[];
    notes: string[];
    startedAt: Date;
    finishedAt: Date | null;
  } | null;
  evidence: Array<{
    id: string;
    channel: string;
    value: string;
    label: string | null;
    sourceKind: string;
    platform: string | null;
    sourceUrl: string;
    pageTitle: string | null;
    evidenceText: string | null;
    confidence: number;
    status: string;
    reviewStatus: string;
    reviewedAt: Date | null;
    timesSeen: number;
    firstSeenAt: Date;
    lastSeenAt: Date;
  }>;
  sources: Array<{
    id: string;
    url: string;
    kind: string;
    platform: string | null;
    status: string;
    httpStatus: number | null;
    title: string | null;
    depth: number;
    error: string | null;
  }>;
}

/** قراءة آخر تحقيق لمؤسسة: الحالة والأدلة والمصادر المفحوصة. */
export async function getOrgResearch(db: Database, tenantId: string, orgId: string): Promise<OrgResearchView> {
  const [run] = await db
    .select()
    .from(researchRuns)
    .where(and(eq(researchRuns.tenantId, tenantId), eq(researchRuns.orgId, orgId)))
    .orderBy(desc(researchRuns.startedAt))
    .limit(1);

  const evidenceRows = await db
    .select()
    .from(contactEvidence)
    .where(and(eq(contactEvidence.tenantId, tenantId), eq(contactEvidence.orgId, orgId)))
    .orderBy(desc(contactEvidence.confidence))
    .limit(100);

  const sourceRows = run
    ? await db
        .select()
        .from(researchSources)
        .where(eq(researchSources.runId, run.id))
        .orderBy(asc(researchSources.createdAt))
        .limit(80)
    : [];

  return {
    latestRun: run
      ? {
          id: run.id,
          status: run.status,
          contactsStatus: run.contactsStatus,
          summary: run.summary,
          provider: run.provider,
          error: run.error,
          stats: (run.stats ?? {}) as Record<string, unknown>,
          queries: Array.isArray(run.queries) ? (run.queries as SearchQueryRecord[]) : [],
          notes: Array.isArray(run.notes) ? run.notes : [],
          startedAt: run.startedAt,
          finishedAt: run.finishedAt,
        }
      : null,
    evidence: evidenceRows.map((e) => ({
      id: e.id,
      channel: e.channel,
      value: e.value,
      label: e.label,
      sourceKind: e.sourceKind,
      platform: e.platform,
      sourceUrl: e.sourceUrl,
      pageTitle: e.pageTitle,
      evidenceText: e.evidenceText,
      confidence: e.confidence,
      status: e.status,
      reviewStatus: e.reviewStatus,
      reviewedAt: e.reviewedAt ?? null,
      timesSeen: e.timesSeen,
      firstSeenAt: e.firstSeenAt,
      lastSeenAt: e.lastSeenAt,
    })),
    sources: sourceRows.map((s) => ({
      id: s.id,
      url: s.url,
      kind: s.kind,
      platform: s.platform,
      status: s.status,
      httpStatus: s.httpStatus,
      title: s.title,
      depth: s.depth,
      error: s.error,
    })),
  };
}

// ---------------------------------------------------------------------------
// طابور المراجعة البشرية: تأكيد أو رفض دليل تواصل
// ---------------------------------------------------------------------------

export interface ReviewQueueItem {
  evidenceId: string;
  orgId: string;
  orgName: string;
  channel: string;
  value: string;
  label: string | null;
  status: string;
  reviewStatus: string;
  sourceKind: string;
  platform: string | null;
  sourceUrl: string;
  evidenceText: string | null;
  confidence: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
}

/** الأدلة التي تحتاج قرارًا بشريًا: لم تُراجع بعد وليست مؤكدة من مصدرين. */
export async function listReviewQueue(db: Database, tenantId: string, limit = 100): Promise<ReviewQueueItem[]> {
  const rows = await db
    .select({
      evidenceId: contactEvidence.id,
      orgId: contactEvidence.orgId,
      orgName: organizations.name,
      channel: contactEvidence.channel,
      value: contactEvidence.value,
      label: contactEvidence.label,
      status: contactEvidence.status,
      reviewStatus: contactEvidence.reviewStatus,
      sourceKind: contactEvidence.sourceKind,
      platform: contactEvidence.platform,
      sourceUrl: contactEvidence.sourceUrl,
      evidenceText: contactEvidence.evidenceText,
      confidence: contactEvidence.confidence,
      firstSeenAt: contactEvidence.firstSeenAt,
      lastSeenAt: contactEvidence.lastSeenAt,
    })
    .from(contactEvidence)
    .innerJoin(organizations, eq(organizations.id, contactEvidence.orgId))
    .where(
      and(
        eq(contactEvidence.tenantId, tenantId),
        eq(contactEvidence.reviewStatus, 'pending'),
        ne(contactEvidence.status, 'official_verified'),
      ),
    )
    .orderBy(asc(contactEvidence.createdAt))
    .limit(limit);
  return rows;
}

export interface ReviewDecisionResult {
  ok: boolean;
  reason?: 'not_found' | 'already_reviewed';
  reviewStatus?: string;
}

/** تسجيل قرار بشري على دليل تواصل: تأكيد يُبقي القناة موثقة بشريًا، ورفض يزيلها من قنوات التواصل. */
export async function decideEvidence(
  db: Database,
  tenantId: string,
  userId: string,
  evidenceId: string,
  decision: 'confirm' | 'reject',
): Promise<ReviewDecisionResult> {
  const [ev] = await db
    .select()
    .from(contactEvidence)
    .where(and(eq(contactEvidence.id, evidenceId), eq(contactEvidence.tenantId, tenantId)))
    .limit(1);
  if (!ev) return { ok: false, reason: 'not_found' };
  if (ev.reviewStatus !== 'pending') return { ok: false, reason: 'already_reviewed' };

  const nowDate = new Date();
  const reviewStatus = decision === 'confirm' ? 'confirmed' : 'rejected';
  await db
    .update(contactEvidence)
    .set({ reviewStatus, reviewedBy: userId, reviewedAt: nowDate })
    .where(eq(contactEvidence.id, ev.id));

  // قنوات جدول contacts لا تشمل العناوين؛ نزامن فقط القنوات المشتركة.
  type ContactChannel = 'phone' | 'whatsapp' | 'email' | 'website' | 'social';
  const contactChannels: string[] = ['phone', 'whatsapp', 'email', 'website', 'social'];
  if (contactChannels.includes(ev.channel)) {
    const contactChannel = ev.channel as ContactChannel;
    const normalized = ev.channel === 'email' ? ev.normalizedValue.toLowerCase() : ev.normalizedValue;
    const where = and(
      eq(contacts.orgId, ev.orgId),
      eq(contacts.channel, contactChannel),
      eq(contacts.value, normalized.slice(0, 500)),
    );
    if (decision === 'confirm') {
      await db.update(contacts).set({ verifiedAt: nowDate }).where(where);
    } else {
      await db.delete(contacts).where(where);
    }
  }

  await recordAudit(db, {
    tenantId,
    actorType: 'user',
    actorId: userId,
    action: decision === 'confirm' ? 'research.evidence_confirmed' : 'research.evidence_rejected',
    entityType: 'contact_evidence',
    entityId: ev.id,
    before: { reviewStatus: 'pending', channel: ev.channel, value: ev.value },
    after: { reviewStatus, orgId: ev.orgId, sourceUrl: ev.sourceUrl },
  });

  return { ok: true, reviewStatus };
}

// ---------------------------------------------------------------------------
// إعادة الفحص المجدول: أقدم المؤسسات فحصًا أولًا
// ---------------------------------------------------------------------------

export interface RecheckSummary {
  orgId: string;
  orgName: string;
  status: string;
  contactsStatus: string;
  error?: string;
}

/**
 * البحث المجدول: يختار مؤسسات حقيقية لم يُبحث فيها من قبل فقط (بحد أقصى 5 لكل تشغيل).
 * لا يُعاد البحث عن أي مؤسسة سبق بحثها.
 */
export async function recheckDueOrganizations(
  db: Database,
  options: RunResearchOptions & { tenantId?: string | null; limit?: number } = {},
): Promise<RecheckSummary[]> {
  const limit = Math.min(Math.max(options.limit ?? MAX_RESEARCH_BATCH, 1), MAX_RESEARCH_BATCH);
  const candidates = await db
    .select({
      id: organizations.id,
      tenantId: organizations.tenantId,
      name: organizations.name,
    })
    .from(organizations)
    .leftJoin(researchRuns, eq(researchRuns.orgId, organizations.id))
    .where(
      and(
        eq(organizations.isSample, false),
        isNull(researchRuns.id),
        options.tenantId ? eq(organizations.tenantId, options.tenantId) : undefined,
      ),
    )
    .orderBy(asc(organizations.createdAt))
    .limit(limit);

  const out: RecheckSummary[] = [];
  for (const org of candidates) {
    try {
      const res = await runOrganizationResearch(db, org.tenantId, 'schedule', org.id, options);
      if (res) out.push({ orgId: org.id, orgName: org.name, status: res.status, contactsStatus: res.contactsStatus });
    } catch (error) {
      out.push({
        orgId: org.id,
        orgName: org.name,
        status: 'failed',
        contactsStatus: 'not_completed',
        error: error instanceof Error ? error.message.slice(0, 200) : 'unknown',
      });
    }
  }
  return out;
}
