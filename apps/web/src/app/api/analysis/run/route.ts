import { NextResponse } from 'next/server';
import { can } from '@madar/core';
import { runOrgAnalysis } from '@madar/agents';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'organizations:write')) {
    return jsonError('forbidden', 'لا تملك صلاحية تحليل المؤسسات.', 403);
  }

  let body: { orgId?: unknown };
  try {
    body = (await request.json()) as { orgId?: unknown };
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }
  const orgId = typeof body.orgId === 'string' ? body.orgId.trim() : '';
  if (!orgId) return jsonError('missing', 'معرّف المؤسسة مطلوب.', 400);

  try {
    const result = await runOrgAnalysis({ db: getDb(), tenantId: session.tid, userId: session.sub }, orgId);
    if (!result) return jsonError('not_found', 'المؤسسة غير موجودة في مساحة العمل.', 404);
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error('analysis_run_failed', error);
    return jsonError('server', 'تعذر إكمال التحليل الآن. حاول مرة أخرى.', 500);
  }
}
