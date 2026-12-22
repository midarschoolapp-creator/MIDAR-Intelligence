import { NextResponse } from 'next/server';
import { can } from '@madar/core';
import { MAX_RESEARCH_BATCH, recheckDueOrganizations } from '@madar/research';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getRenderHtml } from '@/lib/browser';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

/**
 * البحث المجدول: يبحث عن مؤسسات لم يُبحث فيها من قبل فقط (بحد أقصى 5 لكل تشغيل)،
 * ولا يُعيد البحث عن أي مؤسسة سبق بحثها.
 * يُستدعى من المهمة المجدولة (Cron) بسر CRON_SECRET، أو يدويًا من المستخدم المخوّل لمساحة عمله.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const cronSecret = process.env.CRON_SECRET;
  const auth = request.headers.get('authorization') ?? '';
  const isCron = Boolean(cronSecret && auth === `Bearer ${cronSecret}`);

  let tenantId: string | null = null;
  if (!isCron) {
    const session = await getSession();
    if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
    if (!can(session.role, 'organizations:write')) {
      return jsonError('forbidden', 'لا تملك صلاحية إعادة الفحص.', 403);
    }
    tenantId = session.tid;
  }

  try {
    const results = await recheckDueOrganizations(getDb(), {
      tenantId,
      limit: MAX_RESEARCH_BATCH,
      renderHtml: getRenderHtml(),
    });
    return NextResponse.json({ ok: true, count: results.length, results });
  } catch (error) {
    console.error('research_recheck_failed', error);
    return jsonError('server', 'تعذرت إعادة الفحص الآن. حاول مرة أخرى.', 500);
  }
}
