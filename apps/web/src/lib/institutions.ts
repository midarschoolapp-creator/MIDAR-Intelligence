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
      governorate: sql<string | null>`(select l.governorate from org_locations l where l.org_id = ${organizations.id} limit 1)`,
      district: sql<string | null>`(select l.district from org_locations l where l.org_id = ${organizations.id} limit 1)`,
      contactsCount: sql<number>`(select count(*) from contacts c where c.org_id = ${organizations.id})`,
      verifiedCount: sql<number>`(select count(*) from assertions a where a.org_id = ${organizations.id} and a.kind = 'fact' and a.status = 'verified')`,
      conflictCount: sql<number>`(select count(*) from assertions a where a.org_id = ${organizations.id} and a.kind = 'fact' and a.status = 'conflict')`,
      score: sql<number | null>`(select ls.score from lead_scores ls where ls.org_id = ${organizations.id} order by ls.computed_at desc limit 1)`,
    })
    .from(organizations)
    .where(and(...conditions))
    .orderBy(asc(organizations.isSample), desc(organizations.createdAt))
    .limit(Math.min(Math.max(filters.limit ?? 100, 1), 200));

  return rows.map((r) => ({
    ...r,
    contactsCount: Number(r.contactsCount ?? 0),
    verifiedCount: Number(r.verifiedCount ?? 0),
    conflictCount: Number(r.conflictCount ?? 0),
    score: r.score === null || r.score === undefined ? null : Number(r.score),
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

  const productRows =
    competitorRows.length > 0
      ? await db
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
          .where(inArray(competitorProducts.competitorId, competitorRows.map((c) => c.id)))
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
