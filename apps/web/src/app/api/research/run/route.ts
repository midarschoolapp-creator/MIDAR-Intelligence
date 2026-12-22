import { NextResponse } from 'next/server';
import { can } from '@madar/core';
import { hasPriorResearch, normalizeWebsite, runOrganizationResearch } from '@madar/research';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getRenderHtml } from '@/lib/browser';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'organizations:write')) {
    return jsonError('forbidden', 'لا تملك صلاحية تشغيل التحقيق.', 403);
  }

  let body: { orgId?: unknown; website?: unknown; forceRender?: unknown };
  try {
    body = (await request.json()) as { orgId?: unknown; website?: unknown; forceRender?: unknown };
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }
  const orgId = typeof body.orgId === 'string' ? body.orgId.trim() : '';
  if (!orgId) return jsonError('missing', 'معرّف المؤسسة مطلوب.', 400);

  let websiteOverride: string | undefined;
  if (typeof body.website === 'string' && body.website.trim()) {
    const normalized = normalizeWebsite(body.website);
    if (!normalized) return jsonError('bad_website', 'رابط الموقع غير صالح.', 400);
    websiteOverride = normalized;
  }

  try {
    const db = getDb();
    if (await hasPriorResearch(db, session.tid, orgId)) {
      return jsonError('already_researched', 'تم البحث عن هذه المؤسسة من قبل. البحث لا يتكرر.', 409);
    }
    const result = await runOrganizationResearch(db, session.tid, session.sub, orgId, {
      websiteOverride,
      renderHtml: getRenderHtml(),
      forceRender: body.forceRender === true,
    });
    if (!result) return jsonError('not_found', 'المؤسسة غير موجودة في مساحة العمل.', 404);
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error('research_run_failed', error);
    return jsonError('server', 'تعذر إكمال التحقيق الآن. حاول مرة أخرى.', 500);
  }
}
