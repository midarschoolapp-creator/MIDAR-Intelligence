/**
 * محرك التحقق والإدخال (المرحلة 4):
 * - يدمج التكرار: نفس الاسم المطبَّع + نفس المحافظة → نفس المؤسسة.
 * - نفس الاسم في محافظة أخرى → «يحتاج مراجعة» ولا يُدمج تلقائيًا.
 * - كل معلومة تُخزَّن كدليل (assertion) له مصدر وتاريخ جلب ودرجة ثقة.
 * - دليلان من مصدرين مستقلين يتفقان → «موثّق». تعارض القيم → «تعارض».
 */

import { and, eq } from 'drizzle-orm';
import {
  assertions,
  contacts,
  orgLocations,
  organizations,
  recordAudit,
  sourceRecords,
  type Database,
} from '@madar/db';
import type { RawRecord } from './types';
import { canonicalGovernorate, distanceKm, normalizeName } from './normalize';

export type MatchType = 'created' | 'merged' | 'needs_review' | 'skipped';

export interface MatchCandidate {
  orgId: string;
  governorate: string | null;
}

/**
 * قرار المطابقة النقي (قابل للاختبار):
 * - لا مرشحين → إنشاء مؤسسة جديدة.
 * - مرشح في نفس المحافظة → دمج.
 * - غير ذلك → يحتاج مراجعة (لا ندّعي أنهما مختلفان ولا أنهما نفس المؤسسة).
 */
export function decideMatch(
  candidates: MatchCandidate[],
  recordGovernorate: string | null | undefined,
): { type: 'create' | 'merge' | 'needs_review'; orgId?: string } {
  if (candidates.length === 0) return { type: 'create' };
  const gov = recordGovernorate ?? null;
  if (gov) {
    const sameGov = candidates.find((c) => c.governorate === gov);
    if (sameGov) return { type: 'merge', orgId: sameGov.orgId };
  } else {
    const noGov = candidates.find((c) => !c.governorate);
    if (noGov) return { type: 'merge', orgId: noGov.orgId };
  }
  return { type: 'needs_review' };
}

/** هل تتطابق قيمتان لنفس الحقل؟ الإحداثيات تُقارن بالمسافة (أقل من 0.5 كم). */
export function valuesAgree(field: string, a: string, b: string): boolean {
  if (field === 'coordinates') {
    const pa = a.split(',').map(Number);
    const pb = b.split(',').map(Number);
    if (pa.length === 2 && pb.length === 2 && pa.every(Number.isFinite) && pb.every(Number.isFinite)) {
      return distanceKm(pa[0], pa[1], pb[0], pb[1]) < 0.5;
    }
  }
  if (field === 'phone') {
    const digits = (s: string) => s.replace(/\D/g, '').replace(/^967/, '');
    return digits(a) === digits(b);
  }
  if (field === 'website') {
    const norm = (s: string) => s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
    return norm(a) === norm(b);
  }
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export interface IngestOptions {
  db: Database;
  tenantId: string;
  sourceId: string;
  /** درجة الثقة الأساسية للمصدر (0-100). */
  baseConfidence: number;
  /** وقت الجلب الموحّد لكل سجلات التشغيل. */
  fetchedAt: Date;
  records: RawRecord[];
}

export interface IngestSummary {
  created: number;
  merged: number;
  needsReview: number;
  skipped: number;
  assertionsCreated: number;
  assertionsVerified: number;
  conflicts: number;
}

function confidenceFor(base: number, kind: 'new' | 'corroborated' | 'conflict'): number {
  if (kind === 'corroborated') return Math.min(100, base + 10);
  if (kind === 'conflict') return Math.max(20, base - 20);
  return Math.min(100, Math.max(0, base));
}

interface FieldValue {
  field: string;
  value: string;
}

/** الحقول القابلة للتخزين كأدلة من السجل الخام. */
export function recordFields(record: RawRecord): FieldValue[] {
  const fields: FieldValue[] = [{ field: 'name', value: record.name }];
  if (record.type) fields.push({ field: 'type', value: record.type });
  if (record.governorate) fields.push({ field: 'governorate', value: record.governorate });
  if (record.district) fields.push({ field: 'district', value: record.district });
  if (record.address) fields.push({ field: 'address', value: record.address });
  if (
    record.latitude !== undefined &&
    record.longitude !== undefined &&
    Number.isFinite(record.latitude) &&
    Number.isFinite(record.longitude)
  ) {
    fields.push({ field: 'coordinates', value: `${record.latitude.toFixed(5)},${record.longitude.toFixed(5)}` });
  }
  if (record.website) fields.push({ field: 'website', value: record.website });
  if (record.phone) fields.push({ field: 'phone', value: record.phone });
  if (record.email) fields.push({ field: 'email', value: record.email });
  return fields;
}

/**
 * إدخال دفعة سجلات خام في قاعدة البيانات مع الدمج والتحقق.
 * تُستدعى من الخادم فقط، وتعمل ضمن مساحة عمل واحدة.
 */
export async function ingestRecords(options: IngestOptions): Promise<IngestSummary> {
  const { db, tenantId, sourceId, baseConfidence, fetchedAt, records } = options;
  const summary: IngestSummary = {
    created: 0,
    merged: 0,
    needsReview: 0,
    skipped: 0,
    assertionsCreated: 0,
    assertionsVerified: 0,
    conflicts: 0,
  };
  const fetchedAtMs = new Date(fetchedAt);
  const externalIdFor = (record: RawRecord): string =>
    record.externalId ?? `raw-${normalizeName(record.name).replace(/\s+/g, '-')}`;

  for (const record of records) {
    const externalId = externalIdFor(record);
    const nameNormalized = normalizeName(record.name);
    if (!nameNormalized) {
      summary.skipped += 1;
      continue;
    }

    const [already] = await db
      .select({ id: sourceRecords.id })
      .from(sourceRecords)
      .where(
        and(
          eq(sourceRecords.tenantId, tenantId),
          eq(sourceRecords.sourceId, sourceId),
          eq(sourceRecords.externalId, externalId),
        ),
      )
      .limit(1);
    if (already) {
      summary.skipped += 1;
      continue;
    }

    // البحث عن مؤسسات بنفس الاسم المطبَّع في مساحة العمل.
    const existing = await db
      .select({
        orgId: organizations.id,
        governorate: orgLocations.governorate,
        type: organizations.type,
        website: organizations.website,
      })
      .from(organizations)
      .leftJoin(orgLocations, eq(orgLocations.orgId, organizations.id))
      .where(and(eq(organizations.tenantId, tenantId), eq(organizations.nameNormalized, nameNormalized)));
    const uniqueCandidates: MatchCandidate[] = [];
    for (const row of existing) {
      if (!uniqueCandidates.some((c) => c.orgId === row.orgId && c.governorate === (row.governorate ?? null))) {
        uniqueCandidates.push({ orgId: row.orgId, governorate: row.governorate ?? null });
      }
    }

    const recordGov = canonicalGovernorate(record.governorate) ?? record.governorate ?? null;
    const decision = decideMatch(uniqueCandidates, recordGov);

    const rawJson: Record<string, unknown> = { ...record };
    for (const key of Object.keys(rawJson)) {
      if (rawJson[key] === undefined) delete rawJson[key];
    }

    if (decision.type === 'needs_review') {
      const candidateId = uniqueCandidates[0]?.orgId;
      if (candidateId) {
        await db.insert(assertions).values({
          tenantId,
          orgId: candidateId,
          field: 'duplicate_name',
          value: `${record.name} (${recordGov ?? 'بلا محافظة'})`,
          sourceId,
          kind: 'inference',
          confidence: 40,
          status: 'needs_review',
        });
        summary.assertionsCreated += 1;
      }
      await db.insert(sourceRecords).values({
        tenantId,
        sourceId,
        externalId,
        rawName: record.name,
        rawJson,
        rawUrl: record.rawUrl ?? null,
        fetchedAt: fetchedAtMs,
        orgId: null,
        matchType: 'needs_review',
      });
      summary.needsReview += 1;
      continue;
    }

    let orgId: string;
    if (decision.type === 'create') {
      const [created] = await db
        .insert(organizations)
        .values({
          tenantId,
          sectorKey: 'education',
          name: record.name,
          nameNormalized,
          type: (record.type ?? 'other') as typeof organizations.$inferInsert.type,
          website: record.website ?? null,
          isSample: false,
        })
        .returning({ id: organizations.id });
      orgId = created.id;
      await db.insert(orgLocations).values({
        orgId,
        governorate: recordGov,
        district: record.district ?? null,
        address: record.address ?? null,
        latitude: record.latitude ?? null,
        longitude: record.longitude ?? null,
        sourceId,
      });
      if (record.website) {
        await db
          .insert(contacts)
          .values({ orgId, channel: 'website', value: record.website, sourceId, confidence: baseConfidence })
          .onConflictDoNothing();
      }
      if (record.phone) {
        await db
          .insert(contacts)
          .values({ orgId, channel: 'phone', value: record.phone, sourceId, confidence: baseConfidence })
          .onConflictDoNothing();
      }
      if (record.email) {
        await db
          .insert(contacts)
          .values({ orgId, channel: 'email', value: record.email, sourceId, confidence: baseConfidence })
          .onConflictDoNothing();
      }
      summary.created += 1;
    } else {
      orgId = decision.orgId!;
      summary.merged += 1;

      const existingLocations = await db
        .select({
          id: orgLocations.id,
          governorate: orgLocations.governorate,
          district: orgLocations.district,
          latitude: orgLocations.latitude,
          longitude: orgLocations.longitude,
        })
        .from(orgLocations)
        .where(eq(orgLocations.orgId, orgId));
      const locationKnown = existingLocations.some((loc) => {
        if (record.latitude === undefined || record.longitude === undefined) {
          return (
            (loc.governorate ?? null) === recordGov &&
            (!record.district || !loc.district || loc.district === record.district)
          );
        }
        if (loc.latitude === null || loc.longitude === null) return false;
        return distanceKm(loc.latitude, loc.longitude, record.latitude, record.longitude) < 0.5;
      });
      if (!locationKnown && (recordGov || record.latitude !== undefined)) {
        await db.insert(orgLocations).values({
          orgId,
          governorate: recordGov,
          district: record.district ?? null,
          address: record.address ?? null,
          latitude: record.latitude ?? null,
          longitude: record.longitude ?? null,
          sourceId,
        });
      }
      if (record.website) {
        await db
          .insert(contacts)
          .values({ orgId, channel: 'website', value: record.website, sourceId, confidence: baseConfidence })
          .onConflictDoNothing();
        const targetOrg = existing.find((e) => e.orgId === orgId);
        if (targetOrg && !targetOrg.website) {
          await db.update(organizations).set({ website: record.website, updatedAt: new Date() }).where(eq(organizations.id, orgId));
        }
      }
      if (record.phone) {
        await db
          .insert(contacts)
          .values({ orgId, channel: 'phone', value: record.phone, sourceId, confidence: baseConfidence })
          .onConflictDoNothing();
      }
      if (record.email) {
        await db
          .insert(contacts)
          .values({ orgId, channel: 'email', value: record.email, sourceId, confidence: baseConfidence })
          .onConflictDoNothing();
      }
    }

    // الأدلة (assertions) لكل حقل.
    for (const { field, value } of recordFields(record)) {
      const prior = await db
        .select({
          id: assertions.id,
          value: assertions.value,
          status: assertions.status,
          confidence: assertions.confidence,
          sourceId: assertions.sourceId,
        })
        .from(assertions)
        .where(and(eq(assertions.tenantId, tenantId), eq(assertions.orgId, orgId), eq(assertions.field, field)));

      const agreeing = prior.find((p) => valuesAgree(field, p.value, value));
      if (agreeing) {
        if (agreeing.status === 'unverified' && agreeing.sourceId && agreeing.sourceId !== sourceId) {
          await db
            .update(assertions)
            .set({
              status: 'verified',
              confidence: confidenceFor(baseConfidence, 'corroborated'),
              verifiedAt: fetchedAtMs,
            })
            .where(eq(assertions.id, agreeing.id));
          summary.assertionsVerified += 1;
        }
        continue;
      }

      const conflicting = prior.find((p) => p.status === 'conflict' && valuesAgree(field, p.value, value));
      if (conflicting) continue;

      if (prior.length > 0) {
        // قيمة مختلفة عن كل القيم السابقة → تعارض يحتاج مراجعة بشرية.
        await db.insert(assertions).values({
          tenantId,
          orgId,
          field,
          value,
          sourceId,
          kind: 'fact',
          confidence: confidenceFor(baseConfidence, 'conflict'),
          status: 'conflict',
        });
        summary.conflicts += 1;
        summary.assertionsCreated += 1;
      } else {
        await db.insert(assertions).values({
          tenantId,
          orgId,
          field,
          value,
          sourceId,
          kind: 'fact',
          confidence: confidenceFor(baseConfidence, 'new'),
          status: 'unverified',
        });
        summary.assertionsCreated += 1;
      }
    }

    await db.insert(sourceRecords).values({
      tenantId,
      sourceId,
      externalId,
      rawName: record.name,
      rawJson,
      rawUrl: record.rawUrl ?? null,
      fetchedAt: fetchedAtMs,
      orgId,
      matchType: decision.type === 'create' ? 'created' : 'merged',
    });
  }

  if (records.length > 0) {
    await recordAudit(db, {
      tenantId,
      actorType: 'system',
      action: 'sources.ingest',
      entityType: 'source',
      entityId: sourceId,
      after: { ...summary, received: records.length },
    });
  }

  return summary;
}
