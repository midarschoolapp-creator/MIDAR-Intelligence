/**
 * تحليل ملف المؤسسة (المرحلة 5):
 * يقرأ الحقائق من قاعدة البيانات، يحسب درجة ملاءمة مفسَّرة، يستنتج احتياجات محتملة (استنتاجات)،
 * ويحفظ الدرجة والاحتياجات والفرص المقترحة. لا يستدعي أي نموذج مدفوع (التكلفة 0).
 */

import { and, desc, eq } from 'drizzle-orm';
import {
  assertions,
  contacts,
  opportunities,
  organizations,
  orgLocations,
  recordAudit,
} from '@madar/db';
import {
  computeFit,
  FIT_MODEL,
  inferNeeds,
  proposeOpportunities,
  type FitOrgInput,
  type FitReason,
  type FitResult,
  type InferredNeed,
} from './fit';
import { saveScore } from './tools';
import type { BrainContext, OrgTypeDb } from './types';

export interface AnalysisOpportunity {
  id: string;
  type: string;
  description: string;
  confidence: number;
  wasCreated: boolean;
}

export interface AnalysisResult {
  orgId: string;
  orgName: string;
  orgType: OrgTypeDb;
  isSample: boolean;
  fit: FitResult;
  needs: InferredNeed[];
  opportunities: AnalysisOpportunity[];
  factsSummary: {
    total: number;
    verified: number;
    unverified: number;
    needsReview: number;
    conflict: number;
  };
  model: string;
  analyzedAt: string;
}

/** ينفّذ التحليل الكامل لمؤسسة واحدة داخل مساحة العمل ويحفظ نتائجه. */
export async function runOrgAnalysis(ctx: BrainContext, orgId: string): Promise<AnalysisResult | null> {
  const [org] = await ctx.db
    .select({
      id: organizations.id,
      name: organizations.name,
      type: organizations.type,
      website: organizations.website,
      description: organizations.description,
      isSample: organizations.isSample,
    })
    .from(organizations)
    .where(and(eq(organizations.id, orgId), eq(organizations.tenantId, ctx.tenantId)))
    .limit(1);
  if (!org) return null;

  const [location] = await ctx.db
    .select({
      governorate: orgLocations.governorate,
      district: orgLocations.district,
    })
    .from(orgLocations)
    .where(eq(orgLocations.orgId, orgId))
    .limit(1);

  const orgContacts = await ctx.db
    .select({ channel: contacts.channel, value: contacts.value })
    .from(contacts)
    .where(eq(contacts.orgId, orgId));

  const allAssertions = await ctx.db
    .select({
      id: assertions.id,
      field: assertions.field,
      value: assertions.value,
      kind: assertions.kind,
      status: assertions.status,
      confidence: assertions.confidence,
      sourceId: assertions.sourceId,
      createdAt: assertions.createdAt,
    })
    .from(assertions)
    .where(and(eq(assertions.tenantId, ctx.tenantId), eq(assertions.orgId, orgId)))
    .orderBy(desc(assertions.createdAt))
    .limit(400);

  const factAssertions = allAssertions.filter((a) => a.kind === 'fact');
  const existingOpportunities = await ctx.db
    .select({ id: opportunities.id, type: opportunities.type })
    .from(opportunities)
    .where(and(eq(opportunities.tenantId, ctx.tenantId), eq(opportunities.orgId, orgId)));

  const input: FitOrgInput = {
    name: org.name,
    type: org.type as OrgTypeDb,
    website: org.website,
    description: org.description,
    isSample: org.isSample,
    governorate: location?.governorate ?? null,
    district: location?.district ?? null,
    contacts: orgContacts,
    factAssertions: factAssertions.map((a) => ({ field: a.field, status: a.status })),
  };

  const fit = computeFit(input);
  const needs = inferNeeds(input);
  const proposed = proposeOpportunities(needs);

  await saveScore(ctx, {
    orgId,
    score: fit.score,
    reasons: fit.reasons.map((r: FitReason) => ({
      code: r.code,
      reason: r.reason,
      weight: r.weight,
      evidence: r.evidence,
      kind: r.kind,
    })),
    model: FIT_MODEL,
  });

  // حفظ الاحتياجات المحتملة كأدلة من نوع «استنتاج» (وليس حقائق).
  const existingInferences = allAssertions.filter((a) => a.kind === 'inference' && a.field.startsWith('need:'));
  for (const need of needs) {
    const field = `need:${need.code}`;
    const value = `${need.title} — ${need.rationale}`;
    const existing = existingInferences.find((a) => a.field === field);
    if (existing) {
      await ctx.db
        .update(assertions)
        .set({ value, confidence: need.confidence })
        .where(and(eq(assertions.id, existing.id), eq(assertions.tenantId, ctx.tenantId)));
    } else {
      await ctx.db.insert(assertions).values({
        tenantId: ctx.tenantId,
        orgId,
        field,
        value,
        sourceId: null,
        kind: 'inference',
        confidence: need.confidence,
        status: 'unverified',
      });
    }
  }

  // تحويل أعلى الاحتياجات إلى فرص مقترحة (مع وسمها كاستنتاج في الوصف والثقة).
  const savedOpportunities: AnalysisOpportunity[] = [];
  for (const need of proposed) {
    const description = `فرصة مقترحة (استنتاج — تحتاج تحققًا بشريًا): ${need.title} — ${need.rationale}`;
    const existing = existingOpportunities.find((o) => o.type === need.code);
    if (existing) {
      await ctx.db
        .update(opportunities)
        .set({ description, confidence: need.confidence })
        .where(and(eq(opportunities.id, existing.id), eq(opportunities.tenantId, ctx.tenantId)));
      savedOpportunities.push({ id: existing.id, type: need.code, description, confidence: need.confidence, wasCreated: false });
    } else {
      const [created] = await ctx.db
        .insert(opportunities)
        .values({
          tenantId: ctx.tenantId,
          orgId,
          type: need.code,
          description,
          confidence: need.confidence,
          isSample: org.isSample,
        })
        .returning({ id: opportunities.id });
      existingOpportunities.push({ id: created.id, type: need.code });
      savedOpportunities.push({ id: created.id, type: need.code, description, confidence: need.confidence, wasCreated: true });
    }
  }

  const factsSummary = {
    total: factAssertions.length,
    verified: factAssertions.filter((a) => a.status === 'verified').length,
    unverified: factAssertions.filter((a) => a.status === 'unverified').length,
    needsReview: factAssertions.filter((a) => a.status === 'needs_review').length,
    conflict: factAssertions.filter((a) => a.status === 'conflict').length,
  };

  await recordAudit(ctx.db, {
    tenantId: ctx.tenantId,
    actorType: 'agent',
    actorId: 'analysis',
    action: 'analysis.run',
    entityType: 'organization',
    entityId: orgId,
    after: {
      model: FIT_MODEL,
      score: fit.score,
      band: fit.band,
      needs: needs.length,
      opportunities: savedOpportunities.map((o) => ({ type: o.type, created: o.wasCreated })),
    },
  });

  return {
    orgId,
    orgName: org.name,
    orgType: org.type as OrgTypeDb,
    isSample: org.isSample,
    fit,
    needs,
    opportunities: savedOpportunities,
    factsSummary,
    model: FIT_MODEL,
    analyzedAt: new Date().toISOString(),
  };
}
