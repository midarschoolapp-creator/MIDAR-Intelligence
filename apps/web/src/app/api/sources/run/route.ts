import { NextResponse } from 'next/server';
import { can } from '@madar/core';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { runSourceAdapter, SourceError } from '@/lib/sources';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'sources:manage')) {
    return jsonError('forbidden', 'لا تملك صلاحية إدارة مصادر البيانات.', 403);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }

  const adapterId = typeof body.adapterId === 'string' ? body.adapterId.trim() : '';
  const governorate = typeof body.governorate === 'string' ? body.governorate.trim() : '';
  const district = typeof body.district === 'string' && body.district.trim() ? body.district.trim() : undefined;
  const limit = typeof body.limit === 'number' ? body.limit : Number(body.limit ?? 50);

  if (!adapterId || !governorate) {
    return jsonError('missing', 'اختر المصدر والمحافظة.', 400);
  }

  try {
    const result = await runSourceAdapter(getDb(), session.tid, session.sub, {
      adapterId,
      governorate,
      district,
      limit,
    });
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    if (error instanceof SourceError) return jsonError(error.code, error.message, error.status);
    console.error('sources_run_failed', error);
    return jsonError('server', 'تعذر تشغيل المصدر الآن. حاول مرة أخرى.', 500);
  }
}
