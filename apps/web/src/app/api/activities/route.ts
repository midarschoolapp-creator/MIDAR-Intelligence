import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { can } from '@madar/core';
import { ACTIVITY_TYPES_DB, activities, leads, recordAudit } from '@madar/db';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

/** تسجيل متابعة (مكالمة/رسالة/ملاحظة...) على عميل محتمل، مع موعد متابعة اختياري. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'leads:write')) {
    return jsonError('forbidden', 'لا تملك صلاحية تسجيل المتابعات.', 403);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }

  const leadId = typeof body.leadId === 'string' ? body.leadId.trim() : '';
  const type = typeof body.type === 'string' ? body.type : 'note';
  const summary = typeof body.summary === 'string' ? body.summary.trim() : '';
  const outcome = typeof body.outcome === 'string' && body.outcome.trim() ? body.outcome.trim().slice(0, 300) : null;
  const nextFollowUpAtRaw = typeof body.nextFollowUpAt === 'string' ? body.nextFollowUpAt.trim() : '';

  if (!leadId) return jsonError('missing', 'معرّف العميل مطلوب.', 400);
  if (!summary) return jsonError('missing_summary', 'اكتب ملخص المتابعة.', 400);
  if (summary.length > 600) return jsonError('too_long', 'الملخص طويل جدًا (الحد 600 حرف).', 400);
  if (!(ACTIVITY_TYPES_DB as readonly string[]).includes(type)) {
    return jsonError('bad_type', 'نوع متابعة غير معروف.', 400);
  }

  let nextFollowUpAt: Date | null = null;
  if (nextFollowUpAtRaw) {
    const parsed = new Date(nextFollowUpAtRaw);
    if (Number.isNaN(parsed.getTime())) return jsonError('bad_date', 'تاريخ المتابعة غير صالح.', 400);
    nextFollowUpAt = parsed;
  }

  const db = getDb();
  const [lead] = await db
    .select({ id: leads.id, ownerUserId: leads.ownerUserId })
    .from(leads)
    .where(and(eq(leads.id, leadId), eq(leads.tenantId, session.tid)))
    .limit(1);
  if (!lead) return jsonError('not_found', 'العميل غير موجود في مساحة العمل.', 404);

  if (!lead.ownerUserId) {
    await db.update(leads).set({ ownerUserId: session.sub, updatedAt: new Date() }).where(eq(leads.id, leadId));
  }

  const [created] = await db
    .insert(activities)
    .values({
      tenantId: session.tid,
      leadId,
      type: type as (typeof ACTIVITY_TYPES_DB)[number],
      summary,
      outcome,
      createdByUserId: session.sub,
    })
    .returning({ id: activities.id });

  if (nextFollowUpAt) {
    await db
      .update(leads)
      .set({ nextFollowUpAt, updatedAt: new Date() })
      .where(eq(leads.id, leadId));
  }

  await recordAudit(db, {
    tenantId: session.tid,
    actorType: 'user',
    actorId: session.sub,
    action: 'activity.logged',
    entityType: 'lead',
    entityId: leadId,
    after: { activityId: created.id, type, nextFollowUpAt: nextFollowUpAt?.toISOString() ?? null },
  });

  return NextResponse.json({ ok: true, id: created.id });
}
