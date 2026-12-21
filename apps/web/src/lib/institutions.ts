/**
 * قراءة ملفات المؤسسات وبيانات التحليل من قاعدة البيانات (المرحلة 5).
 * للقراءة فقط؛ الحساب والحفظ يتمّان في runOrgAnalysis داخل @madar/agents.
 */

import { and, asc, desc, eq, inArray, like, or, sql, type SQL } from 'drizzle-orm';
import {
  ORG_TYPES_DB,
  assertions,
  competitorProducts,
  competitors,
  contacts,
  leadScores,
  leads,
  opportunities,
  organizations,
  orgLocations,
  sources,
  type Database,
} from '@madar/db';

export interface OrgListRow {
  id: string;
  name: string;
  type: string;
  website: string | null;
  isSample: boolean;
  governorate: string | null;
  district: string | null;
  contactsCount: number;
  verifiedCount: number;
  conflictCount: number;
  score: number | null;
}

export interface InstitutionFilters {
  q?: string;
  governorate?: string;
  type?: string;
  limit?: number;
}

export async function listInstitutions(
  db: Database,
  tenantId: string,
  filters: InstitutionFilters = {},
): Promise<OrgListRow[]> {
  const conditions: SQL[] = [eq(organizations.tenantId, tenantId)];
  if (filters.q) {
    const kw = `%${filters.q}%`;
    conditions.push(or(like(organizations.name, kw), like(organizations.nameNormalized, kw))!);
  }
  if (filters.type) conditions.push(eq(organizations.type, filters.type as (typeof ORG_TYPES_DB)[number]));
  if (filters.governorate) {
    conditions.push(
      sql`(select l.governorate from org_locations l where l.org_id = ${organizations.id} limit 1) like ${`%${filters.governorate}%`}`,
    );
  }

  const rows = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      type: organizations.type,
      website: organizations.website,
      isSample: organizations.isSample,
    })
    .from(organizations)
    .where(and(...conditions))
    .orderBy(asc(organizations.isSample), desc(organizations.createdAt))
    .limit(Math.min(Math.max(filters.limit ?? 100, 1), 200));

  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return [];

  // D1 يحدّ عدد المعاملات المرتبطة في الاستعلام الواحد بـ 100، لذلك نقسّم المعرفات إلى دفعات.
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
  const [locRows, contactRows, assertionRows, scoreRows] = await Promise.all([
    (
      await Promise.all(
        chunks.map((c) =>
          db
            .select({ orgId: orgLocations.orgId, governorate: orgLocations.governorate, district: orgLocations.district })
            .from(orgLocations)
            .where(inArray(orgLocations.orgId, c)),
        ),
      )
    ).flat(),
    (
      await Promise.all(
        chunks.map((c) => db.select({ orgId: contacts.orgId }).from(contacts).where(inArray(contacts.orgId, c))),
      )
    ).flat(),
    (
      await Promise.all(
        chunks.map((c) =>
          db
            .select({ orgId: assertions.orgId, status: assertions.status })
            .from(assertions)
            .where(and(inArray(assertions.orgId, c), eq(assertions.kind, 'fact'))),
        ),
      )
    ).flat(),
    (
      await Promise.all(
        chunks.map((c) =>
          db
            .select({ orgId: leadScores.orgId, score: leadScores.score, computedAt: leadScores.computedAt })
            .from(leadScores)
            .where(inArray(leadScores.orgId, c))
            .orderBy(desc(leadScores.computedAt)),
        ),
      )
    ).flat(),
  ]);
  scoreRows.sort((a, b) => (b.computedAt?.getTime() ?? 0) - (a.computedAt?.getTime() ?? 0));

  const loc = new Map<string, { governorate: string | null; district: string | null }>();
  for (const l of locRows) if (!loc.has(l.orgId)) loc.set(l.orgId, { governorate: l.governorate, district: l.district });
  const contactsBy = new Map<string, number>();
  for (const c of contactRows) contactsBy.set(c.orgId, (contactsBy.get(c.orgId) ?? 0) + 1);
  const verifiedBy = new Map<string, number>();
  const conflictBy = new Map<string, number>();
  for (const a of assertionRows) {
    if (a.status === 'verified') verifiedBy.set(a.orgId, (verifiedBy.get(a.orgId) ?? 0) + 1);
    if (a.status === 'conflict') conflictBy.set(a.orgId, (conflictBy.get(a.orgId) ?? 0) + 1);
  }
  const scoreBy = new Map<string, number>();
  for (const s of scoreRows) if (!scoreBy.has(s.orgId)) scoreBy.set(s.orgId, s.score);

  return rows.map((r) => ({
    ...r,
    governorate: loc.get(r.id)?.governorate ?? null,
    district: loc.get(r.id)?.district ?? null,
    contactsCount: contactsBy.get(r.id) ?? 0,
    verifiedCount: verifiedBy.get(r.id) ?? 0,
    conflictCount: conflictBy.get(r.id) ?? 0,
    score: scoreBy.get(r.id) ?? null,
  }));
}

export interface InstitutionDetail {
  org: {
    id: string;
    name: string;
    type: string;
    status: string;
    website: string | null;
    description: string | null;
    sectorKey: string;
    isSample: boolean;
    createdAt: Date;
  };
  locations: Array<{ governorate: string | null; district: string | null; address: string | null; latitude: number | null; longitude: number | null }>;
  contacts: Array<{ channel: string; value: string; confidence: number | null }>;
  facts: Array<{
    id: string;
    field: string;
    value: string;
    status: string;
    confidence: number;
    sourceName: string | null;
    createdAt: Date;
    verifiedAt: Date | null;
  }>;
  inferences: Array<{
    id: string;
    field: string;
    value: string;
    status: string;
    confidence: number;
    createdAt: Date;
  }>;
  score: {
    score: number;
    model: string | null;
    computedAt: Date;
    reasons: Array<{ reason: string; weight: number; evidence?: string; kind?: 'fact' | 'inference'; code?: string }>;
  } | null;
  opportunities: Array<{ id: string; type: string; description: string; confidence: number; isSample: boolean; createdAt: Date }>;
  competitors: Array<{
    id: string;
    name: string;
    website: string | null;
    notes: string | null;
    products: Array<{ id: string; name: string; priceText: string | null; currency: string | null; sourceName: string | null; publishedAt: Date | null }>;
  }>;
  lead: { id: string; stage: string } | null;
}

export async function getInstitutionDetail(
  db: Database,
  tenantId: string,
  orgId: string,
): Promise<InstitutionDetail | null> {
  const [org] = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      type: organizations.type,
      status: organizations.status,
      website: organizations.website,
      description: organizations.description,
      sectorKey: organizations.sectorKey,
      isSample: organizations.isSample,
      createdAt: organizations.createdAt,
    })
    .from(organizations)
    .where(and(eq(organizations.id, orgId), eq(organizations.tenantId, tenantId)))
    .limit(1);
  if (!org) return null;

  const orgLocationsRows = await db
    .select({
      governorate: orgLocations.governorate,
      district: orgLocations.district,
      address: orgLocations.address,
      latitude: orgLocations.latitude,
      longitude: orgLocations.longitude,
    })
    .from(orgLocations)
    .where(eq(orgLocations.orgId, orgId));

  const orgContacts = await db
    .select({ channel: contacts.channel, value: contacts.value, confidence: contacts.confidence })
    .from(contacts)
    .where(eq(contacts.orgId, orgId));

  const assertionRows = await db
    .select({
      id: assertions.id,
      field: assertions.field,
      value: assertions.value,
      kind: assertions.kind,
      status: assertions.status,
      confidence: assertions.confidence,
      createdAt: assertions.createdAt,
      verifiedAt: assertions.verifiedAt,
      sourceName: sources.name,
    })
    .from(assertions)
    .leftJoin(sources, eq(sources.id, assertions.sourceId))
    .where(and(eq(assertions.tenantId, tenantId), eq(assertions.orgId, orgId)))
    .orderBy(asc(assertions.field), desc(assertions.confidence))
    .limit(300);

  const [scoreRow] = await db
    .select()
    .from(leadScores)
    .where(eq(leadScores.orgId, orgId))
    .orderBy(desc(leadScores.computedAt))
    .limit(1);

  const opportunityRows = await db
    .select()
    .from(opportunities)
    .where(and(eq(opportunities.tenantId, tenantId), eq(opportunities.orgId, orgId)))
    .orderBy(desc(opportunities.confidence))
    .limit(20);

  const [lead] = await db
    .select({ id: leads.id, stage: leads.stage })
    .from(leads)
    .where(and(eq(leads.tenantId, tenantId), eq(leads.orgId, orgId)))
    .limit(1);

  const competitorRows = await db
    .select({
      id: competitors.id,
      name: competitors.name,
      website: competitors.website,
      notes: competitors.notes,
    })
    .from(competitors)
    .where(and(eq(competitors.tenantId, tenantId), eq(competitors.sectorKey, org.sectorKey)))
    .limit(20);

  const compIds = competitorRows.map((c) => c.id);
  const productRows = compIds.length > 0
    ? (
        await Promise.all(
          compIds.reduce<string[][]>((acc, id, i) => {
            if (i % 50 === 0) acc.push([]);
            acc[acc.length - 1].push(id);
            return acc;
          }, []).map((c) =>
            db
              .select({
                id: competitorProducts.id,
                competitorId: competitorProducts.competitorId,
                name: competitorProducts.name,
                priceText: competitorProducts.priceText,
                currency: competitorProducts.currency,
                publishedAt: competitorProducts.publishedAt,
                sourceName: sources.name,
              })
              .from(competitorProducts)
              .leftJoin(sources, eq(sources.id, competitorProducts.sourceId))
              .where(inArray(competitorProducts.competitorId, c)),
          ),
        )
      ).flat()
    : [];

  return {
    org,
    locations: orgLocationsRows,
    contacts: orgContacts,
    facts: assertionRows
      .filter((a) => a.kind === 'fact')
      .map((a) => ({
        id: a.id,
        field: a.field,
        value: a.value,
        status: a.status,
        confidence: a.confidence,
        sourceName: a.sourceName ?? null,
        createdAt: a.createdAt,
        verifiedAt: a.verifiedAt ?? null,
      })),
    inferences: assertionRows
      .filter((a) => a.kind === 'inference')
      .map((a) => ({
        id: a.id,
        field: a.field,
        value: a.value,
        status: a.status,
        confidence: a.confidence,
        createdAt: a.createdAt,
      })),
    score: scoreRow
      ? {
          score: scoreRow.score,
          model: scoreRow.model,
          computedAt: scoreRow.computedAt,
          reasons: Array.isArray(scoreRow.reasons) ? scoreRow.reasons : [],
        }
      : null,
    opportunities: opportunityRows,
    competitors: competitorRows.map((c) => ({
      ...c,
      products: productRows
        .filter((p) => p.competitorId === c.id)
        .map((p) => ({
          id: p.id,
          name: p.name,
          priceText: p.priceText,
          currency: p.currency,
          sourceName: p.sourceName ?? null,
          publishedAt: p.publishedAt ?? null,
        })),
    })),
    lead: lead ?? null,
  };
}
