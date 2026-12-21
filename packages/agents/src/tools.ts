/**
 * أدوات الوكلاء — دوال محددة مسبقًا مع استعلامات مُعامَلة (Drizzle).
 * لا يوجد SQL حر من النموذج ولا من المستخدم. كل أداة تعلن نوع أثرها.
 */

import { and, count, desc, eq, gte, like, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  LEAD_STAGES_DB,
  agentRuns,
  approvals,
  assertions,
  competitors,
  competitorProducts,
  contacts,
  leadScores,
  leads,
  opportunities,
  organizations,
  orgLocations,
  recordAudit,
  sources,
  usageCosts,
} from '@madar/db';
import type { BrainContext, OrgTypeDb, ToolSpec } from './types';
import { ORG_TYPE_LABELS } from './types';

export const TOOL_SPECS: ToolSpec[] = [
  { name: 'orgs.search', effect: 'read', description: 'بحث في مؤسسات مساحة العمل حسب المحافظة/النوع/كلمة' },
  { name: 'orgs.profile', effect: 'read', description: 'ملف مؤسسة: الموقع وقنوات التواصل والأدلة والدرجة' },
  { name: 'orgs.duplicates', effect: 'read', description: 'كشف الأسماء المؤسسية المكررة' },
  { name: 'assertions.reviewQueue', effect: 'read', description: 'أدلة تحتاج مراجعة أو فيها تعارض' },
  { name: 'scores.save', effect: 'write', description: 'حفظ درجة ملاءمة مع أسبابها' },
  { name: 'approvals.request', effect: 'write', description: 'إنشاء طلب موافقة لإجراء خارجي (لا يُرسل شيء)' },
  { name: 'stats.overview', effect: 'read', description: 'إحصاءات عامة: المؤسسات، الفرص، خط المبيعات، الموافقات' },
  { name: 'sources.list', effect: 'read', description: 'قائمة مصادر البيانات المسجلة' },
  { name: 'competitors.list', effect: 'read', description: 'قائمة المنافسين ومنتجاتهم وأسعارهم المنشورة' },
  { name: 'opportunities.create', effect: 'write', description: 'إنشاء فرصة بيع محتملة لمؤسسة مع درجة ثقة' },
  { name: 'leads.list', effect: 'read', description: 'قائمة العملاء المحتملين (leads) حسب المرحلة' },
  { name: 'leads.followups', effect: 'read', description: 'المتابعات القادمة (leads بـ nextFollowUpAt)' },
];

const ORG_TYPES = [
  'school',
  'university',
  'institute',
  'training_center',
  'language_center',
  'quran_center',
  'nursery',
  'academy',
  'other',
] as const;

const searchInput = z.object({
  governorate: z.string().trim().min(1).max(60).optional(),
  orgType: z.enum(ORG_TYPES).optional(),
  keyword: z.string().trim().min(1).max(80).optional(),
  limit: z.number().int().min(1).max(50).default(10),
});

export type SearchOrgsInput = z.infer<typeof searchInput>;

export interface OrgRow {
  id: string;
  name: string;
  type: OrgTypeDb;
  status: string;
  website: string | null;
  description: string | null;
  governorate: string | null;
  district: string | null;
  isSample: boolean;
}

export async function searchOrgs(ctx: BrainContext, raw: Partial<SearchOrgsInput>): Promise<OrgRow[]> {
  const input = searchInput.parse(raw);
  const filters = [eq(organizations.tenantId, ctx.tenantId)];
  if (input.orgType) filters.push(eq(organizations.type, input.orgType));
  if (input.keyword) {
    const kw = `%${input.keyword}%`;
    filters.push(or(like(organizations.name, kw), like(organizations.nameNormalized, kw))!);
  }
  if (input.governorate) {
    const gov = `%${input.governorate}%`;
    filters.push(or(like(orgLocations.governorate, gov), like(orgLocations.district, gov))!);
  }

  const rows = await ctx.db
    .select({
      id: organizations.id,
      name: organizations.name,
      type: organizations.type,
      status: organizations.status,
      website: organizations.website,
      description: organizations.description,
      governorate: orgLocations.governorate,
      district: orgLocations.district,
      isSample: organizations.isSample,
    })
    .from(organizations)
    .leftJoin(orgLocations, eq(orgLocations.orgId, organizations.id))
    .where(and(...filters))
    .orderBy(desc(organizations.createdAt))
    .limit(input.limit);

  return rows as OrgRow[];
}

const profileInput = z.object({ orgId: z.string().min(1).max(64) });

export async function getOrgProfile(ctx: BrainContext, raw: { orgId: string }) {
  const { orgId } = profileInput.parse(raw);
  const [org] = await ctx.db
    .select()
    .from(organizations)
    .where(and(eq(organizations.id, orgId), eq(organizations.tenantId, ctx.tenantId)))
    .limit(1);
  if (!org) return null;

  const [location] = await ctx.db.select().from(orgLocations).where(eq(orgLocations.orgId, orgId)).limit(1);
  const orgContacts = await ctx.db.select().from(contacts).where(eq(contacts.orgId, orgId)).limit(20);
  const orgAssertions = await ctx.db
    .select()
    .from(assertions)
    .where(and(eq(assertions.tenantId, ctx.tenantId), eq(assertions.orgId, orgId)))
    .orderBy(desc(assertions.confidence))
    .limit(30);
  const [score] = await ctx.db
    .select()
    .from(leadScores)
    .where(eq(leadScores.orgId, orgId))
    .orderBy(desc(leadScores.computedAt))
    .limit(1);
  const orgOpportunities = await ctx.db
    .select()
    .from(opportunities)
    .where(and(eq(opportunities.tenantId, ctx.tenantId), eq(opportunities.orgId, orgId)))
    .limit(20);

  return { org, location: location ?? null, contacts: orgContacts, assertions: orgAssertions, score: score ?? null, opportunities: orgOpportunities };
}

export async function findDuplicates(ctx: BrainContext) {
  const rows = await ctx.db
    .select({ nameNormalized: organizations.nameNormalized, n: count() })
    .from(organizations)
    .where(eq(organizations.tenantId, ctx.tenantId))
    .groupBy(organizations.nameNormalized)
    .having(sql`count(*) > 1`)
    .limit(25);
  return rows.map((r) => ({ nameNormalized: r.nameNormalized, count: Number(r.n) }));
}

export async function getReviewQueue(ctx: BrainContext) {
  const rows = await ctx.db
    .select({ status: assertions.status, n: count() })
    .from(assertions)
    .where(eq(assertions.tenantId, ctx.tenantId))
    .groupBy(assertions.status);
  const byStatus: Record<string, number> = {};
  for (const r of rows) byStatus[r.status] = Number(r.n);
  return byStatus;
}

const scoreInput = z.object({
  orgId: z.string().min(1).max(64),
  score: z.number().int().min(0).max(100),
  reasons: z.array(z.object({ reason: z.string().max(200), weight: z.number().int().min(-100).max(100) })).max(20),
  model: z.string().max(60),
});

export async function saveScore(ctx: BrainContext, raw: z.infer<typeof scoreInput>) {
  const input = scoreInput.parse(raw);
  const [org] = await ctx.db
    .select({ id: organizations.id })
    .from(organizations)
    .where(and(eq(organizations.id, input.orgId), eq(organizations.tenantId, ctx.tenantId)))
    .limit(1);
  if (!org) throw new Error('ORG_NOT_FOUND');
  const [row] = await ctx.db
    .insert(leadScores)
    .values({ orgId: input.orgId, score: input.score, reasons: input.reasons, model: input.model })
    .returning({ id: leadScores.id });
  return row;
}

const approvalInput = z.object({
  actionType: z.string().min(1).max(60),
  payload: z.record(z.unknown()),
  requestedByAgent: z.string().min(1).max(30),
});

export async function requestApproval(ctx: BrainContext, raw: z.infer<typeof approvalInput>) {
  const input = approvalInput.parse(raw);
  const [row] = await ctx.db
    .insert(approvals)
    .values({
      tenantId: ctx.tenantId,
      actionType: input.actionType,
      payload: input.payload,
      requestedByAgent: input.requestedByAgent,
      status: 'pending',
    })
    .returning({ id: approvals.id });
  await recordAudit(ctx.db, {
    tenantId: ctx.tenantId,
    actorType: 'agent',
    actorId: input.requestedByAgent,
    action: 'approval.requested',
    entityType: 'approval',
    entityId: row.id,
    after: { actionType: input.actionType },
  });
  return row;
}

export async function getStatsOverview(ctx: BrainContext) {
  const orgsByType = await ctx.db
    .select({ type: organizations.type, n: count() })
    .from(organizations)
    .where(eq(organizations.tenantId, ctx.tenantId))
    .groupBy(organizations.type);
  const byType: Record<string, number> = {};
  for (const r of orgsByType) byType[r.type] = Number(r.n);

  const [sampleRow] = await ctx.db
    .select({ n: count() })
    .from(organizations)
    .where(and(eq(organizations.tenantId, ctx.tenantId), eq(organizations.isSample, true)));
  const sampleCount = Number(sampleRow?.n ?? 0);
  const totalOrgs = Object.values(byType).reduce((a, b) => a + b, 0);

  const leadsByStage = await ctx.db
    .select({ stage: leads.stage, n: count() })
    .from(leads)
    .where(eq(leads.tenantId, ctx.tenantId))
    .groupBy(leads.stage);
  const stages: Record<string, number> = {};
  for (const r of leadsByStage) stages[r.stage] = Number(r.n);

  const [opps] = await ctx.db
    .select({ n: count() })
    .from(opportunities)
    .where(eq(opportunities.tenantId, ctx.tenantId));
  const [pendingApprovals] = await ctx.db
    .select({ n: count() })
    .from(approvals)
    .where(and(eq(approvals.tenantId, ctx.tenantId), eq(approvals.status, 'pending')));
  const [sourceCount] = await ctx.db
    .select({ n: count() })
    .from(sources)
    .where(eq(sources.tenantId, ctx.tenantId));
  const [assertionCount] = await ctx.db
    .select({ n: count() })
    .from(assertions)
    .where(eq(assertions.tenantId, ctx.tenantId));

  return {
    totalOrgs,
    sampleOrgs: sampleCount,
    realOrgs: totalOrgs - sampleCount,
    byType,
    stages,
    opportunities: Number(opps?.n ?? 0),
    pendingApprovals: Number(pendingApprovals?.n ?? 0),
    sources: Number(sourceCount?.n ?? 0),
    assertions: Number(assertionCount?.n ?? 0),
  };
}

export async function listSources(ctx: BrainContext) {
  return ctx.db
    .select({
      id: sources.id,
      name: sources.name,
      adapterId: sources.adapterId,
      kind: sources.kind,
      url: sources.url,
      lastFetchedAt: sources.lastFetchedAt,
    })
    .from(sources)
    .where(eq(sources.tenantId, ctx.tenantId))
    .limit(30);
}

/** مجموع تكلفة اليوم بالدولار لمساحة العمل. */
export async function sumTodayCostUsd(ctx: BrainContext, dayStart: Date): Promise<number> {
  const [row] = await ctx.db
    .select({ total: sql<number>`coalesce(sum(${usageCosts.costUsd}), 0)` })
    .from(usageCosts)
    .where(and(eq(usageCosts.tenantId, ctx.tenantId), gte(usageCosts.createdAt, dayStart)));
  return Number(row?.total ?? 0);
}

export async function recordUsage(
  ctx: BrainContext,
  input: { provider: string; model: string; tokensIn: number; tokensOut: number; costUsd: number; refType: string; refId: string },
) {
  await ctx.db.insert(usageCosts).values({
    tenantId: ctx.tenantId,
    provider: input.provider,
    model: input.model,
    tokensIn: input.tokensIn,
    tokensOut: input.tokensOut,
    costUsd: input.costUsd,
    refType: input.refType,
    refId: input.refId,
  });
}

export async function startAgentRun(ctx: BrainContext, agentKey: string, model: string): Promise<string> {
  const [row] = await ctx.db
    .insert(agentRuns)
    .values({ tenantId: ctx.tenantId, agentKey, model, status: 'running' })
    .returning({ id: agentRuns.id });
  return row.id;
}

export async function finishAgentRun(ctx: BrainContext, runId: string, status: 'succeeded' | 'failed') {
  await ctx.db
    .update(agentRuns)
    .set({ status, finishedAt: new Date(), tokensIn: 0, tokensOut: 0, costUsd: 0 })
    .where(and(eq(agentRuns.id, runId), eq(agentRuns.tenantId, ctx.tenantId)));
}

/** قائمة المنافسين ومنتجاتهم وأسعارهم المنشورة لمساحة العمل. */
export async function listCompetitors(ctx: BrainContext) {
  const comps = await ctx.db
    .select()
    .from(competitors)
    .where(eq(competitors.tenantId, ctx.tenantId))
    .orderBy(desc(competitors.createdAt))
    .limit(30);
  const result: Array<{
    id: string;
    name: string;
    website: string | null;
    notes: string | null;
    products: Array<{ name: string; priceText: string | null; currency: string | null }>;
  }> = [];
  for (const c of comps) {
    const products = await ctx.db
      .select({
        name: competitorProducts.name,
        priceText: competitorProducts.priceText,
        currency: competitorProducts.currency,
      })
      .from(competitorProducts)
      .where(eq(competitorProducts.competitorId, c.id))
      .limit(20);
    result.push({
      id: c.id,
      name: c.name,
      website: c.website,
      notes: c.notes,
      products,
    });
  }
  return result;
}

const opportunityInput = z.object({
  orgId: z.string().min(1).max(64),
  type: z.string().min(1).max(60),
  description: z.string().min(1).max(500),
  confidence: z.number().int().min(0).max(100).default(50),
  isSample: z.boolean().default(false),
});

/** إنشاء فرصة بيع محتملة لمؤسسة. */
export async function createOpportunity(ctx: BrainContext, raw: z.infer<typeof opportunityInput>) {
  const input = opportunityInput.parse(raw);
  const [org] = await ctx.db
    .select({ id: organizations.id })
    .from(organizations)
    .where(and(eq(organizations.id, input.orgId), eq(organizations.tenantId, ctx.tenantId)))
    .limit(1);
  if (!org) throw new Error('ORG_NOT_FOUND');
  const [row] = await ctx.db
    .insert(opportunities)
    .values({
      tenantId: ctx.tenantId,
      orgId: input.orgId,
      type: input.type,
      description: input.description,
      confidence: input.confidence,
      isSample: input.isSample,
    })
    .returning({ id: opportunities.id });
  return row;
}

/** قائمة العملاء المحتملين (leads) حسب المرحلة. */
export async function listLeads(ctx: BrainContext, raw?: { stage?: string; limit?: number }) {
  const limit = raw?.limit ?? 30;
  const filters = [eq(leads.tenantId, ctx.tenantId)];
  if (raw?.stage) filters.push(eq(leads.stage, raw.stage as (typeof LEAD_STAGES_DB)[number]));
  const rows = await ctx.db
    .select({
      id: leads.id,
      orgId: leads.orgId,
      orgName: organizations.name,
      stage: leads.stage,
      nextFollowUpAt: leads.nextFollowUpAt,
      ownerUserId: leads.ownerUserId,
      createdAt: leads.createdAt,
    })
    .from(leads)
    .innerJoin(organizations, eq(organizations.id, leads.orgId))
    .where(and(...filters))
    .orderBy(desc(leads.updatedAt))
    .limit(limit);
  return rows;
}

/** المتابعات القادمة: leads بـ nextFollowUpAt (خلال 7 أيام أو متأخرة). */
export async function listFollowUps(ctx: BrainContext) {
  const now = new Date();
  const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const rows = await ctx.db
    .select({
      id: leads.id,
      orgId: leads.orgId,
      orgName: organizations.name,
      stage: leads.stage,
      nextFollowUpAt: leads.nextFollowUpAt,
      ownerUserId: leads.ownerUserId,
    })
    .from(leads)
    .innerJoin(organizations, eq(organizations.id, leads.orgId))
    .where(eq(leads.tenantId, ctx.tenantId))
    .orderBy(leads.nextFollowUpAt)
    .limit(50);
  return rows.filter((r) => r.nextFollowUpAt && new Date(r.nextFollowUpAt) <= weekAhead);
}

export { ORG_TYPE_LABELS };
