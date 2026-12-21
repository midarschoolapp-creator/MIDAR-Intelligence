import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { can } from '@madar/core';
import { approvals, recordAudit } from '@madar/db';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

/**
 * قرار على طلب موافقة (approved / rejected).
 * ملاحظة: الموافقة تسجل القرار فقط ولا ترسل أي رسالة أو تنفذ أي إجراء خارجي تلقائيًا.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'approvals:decide')) {
    return jsonError('forbidden', 'لا تملك صلاحية قرار الموافقات.', 403);
  }

  let body: { approvalId?: unknown; decision?: unknown };
  try {
    body = (await request.json()) as { approvalId?: unknown; decision?: unknown };
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }

  const approvalId = typeof body.approvalId === 'string' ? body.approvalId.trim() : '';
  const decision = body.decision === 'approved' || body.decision === 'rejected' ? body.decision : '';
  if (!approvalId) return jsonError('missing', 'معرّف الطلب مطلوب.', 400);
  if (!decision) return jsonError('bad_decision', 'القرار يجب أن يكون approved أو rejected.', 400);

  const db = getDb();
  const [row] = await db
    .select()
    .from(approvals)
    .where(and(eq(approvals.id, approvalId), eq(approvals.tenantId, session.tid)))
    .limit(1);
  if (!row) return jsonError('not_found', 'الطلب غير موجود.', 404);
  if (row.status !== 'pending') {
    return jsonError('already_decided', 'هذا الطلب اتُّخذ فيه قرار سابقًا.', 409);
  }

  await db
    .update(approvals)
    .set({ status: decision, decidedByUserId: session.sub, decidedAt: new Date() })
    .where(eq(approvals.id, approvalId));

  await recordAudit(db, {
    tenantId: session.tid,
    actorType: 'user',
    actorId: session.sub,
    action: decision === 'approved' ? 'approval.approved' : 'approval.rejected',
    entityType: 'approval',
    entityId: approvalId,
    before: { status: row.status },
    after: { status: decision, actionType: row.actionType, note: 'قرار مسجل فقط؛ لا إرسال تلقائي' },
  });

  return NextResponse.json({
    ok: true,
    status: decision,
    note: 'سُجّل القرار فقط. لا يُرسل أي شيء خارجيًا تلقائيًا من هذه الشاشة.',
  });
}
