/**
 * استعلامات القراءة للوحة القيادة والتقارير وإدارة العملاء (المرحلة 6).
 */

import { and, count, desc, eq, gte, inArray, like, or, sql } from 'drizzle-orm';
import {
  activities,
  agentRuns,
  approvals,
  assertions,
  competitorProducts,
  competitors,
  contacts,
  jobs,
  leadScores,
  leads,
  memberships,
  opportunities,
  organizations,
  orgLocations,
  sourceRuns,
  sources,
  usageCosts,
  type Database,
} from '@madar/db';

async function orgFacts(db: Database, tenantId: string) {
  return db
    .select({
      id: organizations.id,
      name: organizations.name,
      type: organizations.type,
      isSample: organizations.isSample,
      createdAt: organizations.createdAt,
      governorate: sql<string | null>`(select l.governorate from org_locations l where l.org_id = ${organizations.id} limit 1)`,
    })
    .from(organizations)
    .where(eq(organizations.tenantId, tenantId))
    .limit(5000);
}

function countBy<T extends string>(items: Array<{ key: T | null }>): Array<{ key: string; n: number }> {
  const map = new Map<string, number>();
  for (const item of items) {
    const k = item.key ?? 'غير محدد';
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .map(([key, n]) => ({ key, n }))
    .sort((a, b) => b.n - a.n);
}

export async function getDashboardData(db: Database, tenantId: string) {
  const orgs = await orgFacts(db, tenantId);
  const real = orgs.filter((o) => !o.isSample);
  const [assertRows, oppRows, apprRows, sourceRows, runRows, costs] = await Promise.all([
    db
      .select({ status: assertions.status, n: count() })
      .from(assertions)
      .where(eq(assertions.tenantId, tenantId))
      .groupBy(assertions.status),
    db.select({ n: count() }).from(opportunities).where(eq(opportunities.tenantId, tenantId)),
    db
      .select({ n: count() })
      .from(approvals)
      .where(and(eq(approvals.tenantId, tenantId), eq(approvals.status, 'pending'))),
    db.select({ n: count() }).from(sources).where(eq(sources.tenantId, tenantId)),
    db
      .select({
        adapterId: sourceRuns.adapterId,
        status: sourceRuns.status,
        recordsSeen: sourceRuns.recordsSeen,
        recordsCreated: sourceRuns.recordsCreated,
        startedAt: sourceRuns.startedAt,
      })
      .from(sourceRuns)
      .where(eq(sourceRuns.tenantId, tenantId))
      .orderBy(desc(sourceRuns.startedAt))
      .limit(6),
    db
      .select({ total: sql<number>`coalesce(sum(${usageCosts.costUsd}), 0)` })
      .from(usageCosts)
      .where(eq(usageCosts.tenantId, tenantId)),
  ]);

  const leadStageRows = await db
    .select({ stage: leads.stage, n: count() })
    .from(leads)
    .where(eq(leads.tenantId, tenantId))
    .groupBy(leads.stage);
  const stages: Record<string, number> = {};
  for (const r of leadStageRows) stages[r.stage] = Number(r.n);

  const [scored] = await db
    .select({ n: count() })
    .from(leadScores)
    .where(
      sql`${leadScores.orgId} in (select id from organizations where tenant_id = ${tenantId})`,
    );

  const factAssertions = await db
    .select({ n: count() })
    .from(assertions)
    .where(and(eq(assertions.tenantId, tenantId), eq(assertions.kind, 'fact')));

  const byStatus: Record<string, number> = {};
  for (const r of assertRows) byStatus[r.status] = Number(r.n);

  return {
    orgs: {
      total: orgs.length,
      real: real.length,
      sample: orgs.length - real.length,
      scoredOrgs: Number(scored?.n ?? 0),
      byType: countBy(real.map((o) => ({ key: o.type as string | null }))),
      byGovernorate: countBy(real.map((o) => ({ key: o.governorate }))),
    },
    assertions: {
      facts: Number(factAssertions[0]?.n ?? 0),
      verified: byStatus.verified ?? 0,
      unverified: byStatus.unverified ?? 0,
      needsReview: byStatus.needs_review ?? 0,
      conflict: byStatus.conflict ?? 0,
    },
    opportunities: Number(oppRows[0]?.n ?? 0),
    pendingApprovals: Number(apprRows[0]?.n ?? 0),
    sources: Number(sourceRows[0]?.n ?? 0),
    stages,
    recentRuns: runRows,
    totalCostUsd: Number(costs[0]?.total ?? 0),
  };
}

export async function getLeadsData(db: Database, tenantId: string) {
  const leadRows = await db
    .select({
      id: leads.id,
      orgId: leads.orgId,
      orgName: organizations.name,
      orgType: organizations.type,
      isSample: organizations.isSample,
      governorate: sql<string | null>`(select l.governorate from org_locations l where l.org_id = ${leads.orgId} limit 1)`,
      stage: leads.stage,
      nextFollowUpAt: leads.nextFollowUpAt,
      updatedAt: leads.updatedAt,
    })
    .from(leads)
    .innerJoin(organizations, eq(organizations.id, leads.orgId))
    .where(eq(leads.tenantId, tenantId))
    .orderBy(desc(leads.updatedAt))
    .limit(200);

  const leadIds = leadRows.map((l) => l.id);
  const activityRows =
    leadIds.length > 0
      ? await db
          .select({
            id: activities.id,
            leadId: activities.leadId,
            type: activities.type,
            summary: activities.summary,
            outcome: activities.outcome,
            occurredAt: activities.occurredAt,
          })
          .from(activities)
          .where(inArray(activities.leadId, leadIds))
          .orderBy(desc(activities.occurredAt))
          .limit(200)
      : [];

  const availableOrgs = await db
    .select({ id: organizations.id, name: organizations.name, isSample: organizations.isSample })
    .from(organizations)
    .where(
      and(
        eq(organizations.tenantId, tenantId),
        sql`${organizations.id} not in (select org_id from leads where tenant_id = ${tenantId})`,
      ),
    )
    .orderBy(desc(organizations.createdAt))
    .limit(100);

  return { leads: leadRows, activities: activityRows, availableOrgs };
}

export async function getOpportunitiesData(db: Database, tenantId: string) {
  return db
    .select({
      id: opportunities.id,
      orgId: opportunities.orgId,
      orgName: organizations.name,
      orgType: organizations.type,
      isSample: opportunities.isSample,
      type: opportunities.type,
      description: opportunities.description,
      confidence: opportunities.confidence,
      createdAt: opportunities.createdAt,
      governorate: sql<string | null>`(select l.governorate from org_locations l where l.org_id = ${opportunities.orgId} limit 1)`,
    })
    .from(opportunities)
    .innerJoin(organizations, eq(organizations.id, opportunities.orgId))
    .where(eq(opportunities.tenantId, tenantId))
    .orderBy(desc(opportunities.confidence), desc(opportunities.createdAt))
    .limit(300);
}

export async function getCompetitorsData(db: Database, tenantId: string) {
  const comps = await db
    .select()
    .from(competitors)
    .where(eq(competitors.tenantId, tenantId))
    .orderBy(desc(competitors.createdAt))
    .limit(100);
  const ids = comps.map((c) => c.id);
  const products =
    ids.length > 0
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
          .where(inArray(competitorProducts.competitorId, ids))
      : [];
  const sourceList = await db
    .select({ id: sources.id, name: sources.name })
    .from(sources)
    .where(eq(sources.tenantId, tenantId));
  return { competitors: comps, products, sources: sourceList };
}

export async function getApprovalsData(db: Database, tenantId: string) {
  return db
    .select()
    .from(approvals)
    .where(eq(approvals.tenantId, tenantId))
    .orderBy(desc(approvals.createdAt))
    .limit(100);
}

export async function getActivityData(db: Database, tenantId: string) {
  const runs = await db
    .select()
    .from(agentRuns)
    .where(eq(agentRuns.tenantId, tenantId))
    .orderBy(desc(agentRuns.startedAt))
    .limit(60);
  const jobRows = await db
    .select()
    .from(jobs)
    .where(eq(jobs.tenantId, tenantId))
    .orderBy(desc(jobs.createdAt))
    .limit(30);
  const byAgent = await db
    .select({ agentKey: agentRuns.agentKey, n: count() })
    .from(agentRuns)
    .where(eq(agentRuns.tenantId, tenantId))
    .groupBy(agentRuns.agentKey);
  return { runs, jobs: jobRows, byAgent };
}

export async function getReportsData(db: Database, tenantId: string) {
  const base = await getDashboardData(db, tenantId);
  const srcRows = await db
    .select({
      adapterId: sources.adapterId,
      name: sources.name,
      kind: sources.kind,
      lastFetchedAt: sources.lastFetchedAt,
    })
    .from(sources)
    .where(eq(sources.tenantId, tenantId));
  const runRows = await db
    .select()
    .from(sourceRuns)
    .where(eq(sourceRuns.tenantId, tenantId))
    .orderBy(desc(sourceRuns.startedAt))
    .limit(20);
  const costByProvider = await db
    .select({
      provider: usageCosts.provider,
      model: usageCosts.model,
      cost: sql<number>`coalesce(sum(${usageCosts.costUsd}), 0)`,
      calls: count(),
    })
    .from(usageCosts)
    .where(eq(usageCosts.tenantId, tenantId))
    .groupBy(usageCosts.provider, usageCosts.model);
  const agentByKey = await db
    .select({ agentKey: agentRuns.agentKey, n: count() })
    .from(agentRuns)
    .where(eq(agentRuns.tenantId, tenantId))
    .groupBy(agentRuns.agentKey);
  const contactCount = await db
    .select({ n: count() })
    .from(contacts)
    .where(sql`${contacts.orgId} in (select id from organizations where tenant_id = ${tenantId})`);
  return { base, sources: srcRows, runs: runRows, costByProvider, agentByKey, contacts: Number(contactCount[0]?.n ?? 0) };
}

export async function getSettingsData(db: Database, tenantId: string) {
  const costRows = await db
    .select({
      provider: usageCosts.provider,
      model: usageCosts.model,
      cost: sql<number>`coalesce(sum(${usageCosts.costUsd}), 0)`,
      calls: count(),
      tokensIn: sql<number>`coalesce(sum(${usageCosts.tokensIn}), 0)`,
      tokensOut: sql<number>`coalesce(sum(${usageCosts.tokensOut}), 0)`,
    })
    .from(usageCosts)
    .where(eq(usageCosts.tenantId, tenantId))
    .groupBy(usageCosts.provider, usageCosts.model);
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const [today] = await db
    .select({ total: sql<number>`coalesce(sum(${usageCosts.costUsd}), 0)`, calls: count() })
    .from(usageCosts)
    .where(and(eq(usageCosts.tenantId, tenantId), gte(usageCosts.createdAt, dayStart)));
  const [approvalN] = await db.select({ n: count() }).from(approvals).where(eq(approvals.tenantId, tenantId));
  const [sourceN] = await db.select({ n: count() }).from(sources).where(eq(sources.tenantId, tenantId));
  const [orgN] = await db.select({ n: count() }).from(organizations).where(eq(organizations.tenantId, tenantId));
  const [userN] = await db
    .select({ n: count() })
    .from(memberships)
    .where(eq(memberships.tenantId, tenantId));
  return {
    costRows,
    todayUsd: Number(today?.total ?? 0),
    todayCalls: Number(today?.calls ?? 0),
    approvals: Number(approvalN?.n ?? 0),
    sources: Number(sourceN?.n ?? 0),
    orgs: Number(orgN?.n ?? 0),
    users: Number(userN?.n ?? 0),
  };
}

export async function searchWorkspace(db: Database, tenantId: string, q: string) {
  const kw = `%${q}%`;
  const [orgRows, oppRows, compRows, sourceRows] = await Promise.all([
    db
      .select({
        id: organizations.id,
        name: organizations.name,
        type: organizations.type,
        isSample: organizations.isSample,
        governorate: sql<string | null>`(select l.governorate from org_locations l where l.org_id = ${organizations.id} limit 1)`,
      })
      .from(organizations)
      .where(
        and(
          eq(organizations.tenantId, tenantId),
          or(
            like(organizations.name, kw),
            like(organizations.nameNormalized, kw),
            sql`(select l.governorate from org_locations l where l.org_id = ${organizations.id} limit 1) like ${kw}`,
          )!,
        ),
      )
      .limit(25),
    db
      .select({
        id: opportunities.id,
        orgId: opportunities.orgId,
        orgName: organizations.name,
        description: opportunities.description,
        confidence: opportunities.confidence,
      })
      .from(opportunities)
      .innerJoin(organizations, eq(organizations.id, opportunities.orgId))
      .where(and(eq(opportunities.tenantId, tenantId), like(opportunities.description, kw)))
      .limit(10),
    db
      .select({ id: competitors.id, name: competitors.name, website: competitors.website })
      .from(competitors)
      .where(and(eq(competitors.tenantId, tenantId), like(competitors.name, kw)))
      .limit(10),
    db
      .select({ id: sources.id, name: sources.name, adapterId: sources.adapterId })
      .from(sources)
      .where(and(eq(sources.tenantId, tenantId), like(sources.name, kw)))
      .limit(10),
  ]);
  return { orgs: orgRows, opportunities: oppRows, competitors: compRows, sources: sourceRows };
}

export async function listOrgOptions(db: Database, tenantId: string) {
  return db
    .select({ id: organizations.id, name: organizations.name, isSample: organizations.isSample })
    .from(organizations)
    .where(eq(organizations.tenantId, tenantId))
    .orderBy(desc(organizations.createdAt))
    .limit(200);
}

export { orgLocations };
