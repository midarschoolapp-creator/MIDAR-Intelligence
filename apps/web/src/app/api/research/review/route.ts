import { NextResponse } from 'next/server';
import { can } from '@madar/core';
import { decideEvidence } from '@madar/research';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

/** قرار بشري على دليل تواصل: تأكيد (يبقى موثقًا بشريًا) أو رفض (يُزال من قنوات التواصل). */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'organizations:write')) {
    return jsonError('forbidden', 'لا تملك صلاحية مراجعة الأدلة.', 403);
  }

  let body: { evidenceId?: unknown; decision?: unknown };
  try {
    body = (await request.json()) as { evidenceId?: unknown; decision?: unknown };
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }
  const evidenceId = typeof body.evidenceId === 'string' ? body.evidenceId.trim() : '';
  const decision = body.decision === 'confirm' || body.decision === 'reject' ? body.decision : null;
  if (!evidenceId) return jsonError('missing', 'معرّف الدليل مطلوب.', 400);
  if (!decision) return jsonError('bad_decision', 'القرار يجب أن يكون confirm أو reject.', 400);

  try {
    const result = await decideEvidence(getDb(), session.tid, session.sub, evidenceId, decision);
    if (!result.ok) {
      if (result.reason === 'not_found') return jsonError('not_found', 'الدليل غير موجود.', 404);
      return jsonError('already_reviewed', 'هذا الدليل رُوجع سابقًا.', 409);
    }
    return NextResponse.json({ ok: true, reviewStatus: result.reviewStatus });
  } catch (error) {
    console.error('research_review_failed', error);
    return jsonError('server', 'تعذر تسجيل القرار الآن. حاول مرة أخرى.', 500);
  }
}
