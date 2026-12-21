import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { can } from '@madar/core';
import { LEAD_STAGES_DB, leads, organizations, recordAudit } from '@madar/db';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

/** إنشاء عميل محتمل في خط المبيعات أو نقل مرحلته. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'leads:write')) {
    return jsonError('forbidden', 'لا تملك صلاحية إدارة العملاء المحتملين.', 403);
  }

  let body: { orgId?: unknown; stage?: unknown };
  try {
    body = (await request.json()) as { orgId?: unknown; stage?: unknown };
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }

  const orgId = typeof body.orgId === 'string' ? body.orgId.trim() : '';
  const stage = typeof body.stage === 'string' ? body.stage : 'new';
  if (!orgId) return jsonError('missing', 'معرّف المؤسسة مطلوب.', 400);
  if (!(LEAD_STAGES_DB as readonly string[]).includes(stage)) {
    return jsonError('bad_stage', 'مرحلة غير معروفة.', 400);
  }

  const db = getDb();
  const [org] = await db
    .select({ id: organizations.id, name: organizations.name })
    .from(organizations)
    .where(and(eq(organizations.id, orgId), eq(organizations.tenantId, session.tid)))
    .limit(1);
  if (!org) return jsonError('not_found', 'المؤسسة غير موجودة في مساحة العمل.', 404);

  const [existing] = await db
    .select({ id: leads.id, stage: leads.stage })
    .from(leads)
    .where(and(eq(leads.tenantId, session.tid), eq(leads.orgId, orgId)))
    .limit(1);

  if (existing) {
    if (existing.stage !== stage) {
      await db
        .update(leads)
        .set({ stage: stage as (typeof LEAD_STAGES_DB)[number], updatedAt: new Date() })
        .where(eq(leads.id, existing.id));
      await recordAudit(db, {
        tenantId: session.tid,
        actorType: 'user',
        actorId: session.sub,
        action: 'lead.stage_changed',
        entityType: 'lead',
        entityId: existing.id,
        before: { stage: existing.stage },
        after: { stage },
      });
    }
    return NextResponse.json({ ok: true, id: existing.id });
  }

  const [created] = await db
    .insert(leads)
    .values({
      tenantId: session.tid,
      orgId,
      stage: stage as (typeof LEAD_STAGES_DB)[number],
      ownerUserId: session.sub,
    })
    .returning({ id: leads.id });

  await recordAudit(db, {
    tenantId: session.tid,
    actorType: 'user',
    actorId: session.sub,
    action: 'lead.created',
    entityType: 'lead',
    entityId: created.id,
    after: { orgId, orgName: org.name, stage },
  });
  return NextResponse.json({ ok: true, id: created.id });
}
