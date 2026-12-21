import { NextResponse } from 'next/server';
import { can } from '@madar/core';
import { parseManualFile } from '@madar/sources';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { runManualImport, SourceError } from '@/lib/sources';

export const runtime = 'nodejs';

const MAX_BYTES = 2 * 1024 * 1024;

function jsonError(code: string, message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: code, message, ...extra }, { status });
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'sources:manage')) {
    return jsonError('forbidden', 'لا تملك صلاحية إدارة مصادر البيانات.', 403);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }

  const file = form.get('file');
  const governorate = String(form.get('governorate') ?? '').trim();
  const dryRun = String(form.get('dryRun') ?? '') === 'true';

  if (!(file instanceof File)) return jsonError('missing_file', 'اختر ملف CSV أو XLSX.', 400);
  if (!governorate) return jsonError('missing_governorate', 'اختر المحافظة.', 400);
  if (file.size === 0) return jsonError('empty_file', 'الملف فارغ.', 400);
  if (file.size > MAX_BYTES) return jsonError('too_large', 'حجم الملف أكبر من 2 ميجابايت.', 413);

  let parsed: ReturnType<typeof parseManualFile>;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    parsed = parseManualFile(file.name, bytes);
  } catch (error) {
    const msg = error instanceof Error && error.message.startsWith('XLS_UNSUPPORTED')
      ? 'صيغة XLS القديمة غير مدعومة. احفظ الملف بصيغة XLSX أو CSV.'
      : 'تعذر قراءة الملف. تأكد أنه ملف CSV أو XLSX صالح.';
    return jsonError('parse_failed', msg, 400);
  }

  if (parsed.records.length === 0) {
    return jsonError('no_rows', 'لا توجد صفوف صالحة. يجب أن يحتوي الملف على عمود باسم المؤسسة (الاسم/اسم المؤسسة).', 400, {
      columns: parsed.columns,
    });
  }

  const preview = {
    columns: parsed.columns,
    total: parsed.records.length,
    skippedNoName: parsed.skippedNoName,
    sample: parsed.records.slice(0, 10).map((r) => ({
      name: r.name,
      governorate: r.governorate ?? null,
      district: r.district ?? null,
      type: r.type ?? null,
      phone: r.phone ?? null,
      email: r.email ?? null,
      website: r.website ?? null,
    })),
  };

  if (dryRun) {
    return NextResponse.json({ ok: true, dryRun: true, preview });
  }

  try {
    const result = await runManualImport(getDb(), session.tid, session.sub, {
      records: parsed.records,
      governorate,
    });
    return NextResponse.json({ ok: true, dryRun: false, preview, result });
  } catch (error) {
    if (error instanceof SourceError) return jsonError(error.code, error.message, error.status);
    console.error('sources_upload_failed', error);
    return jsonError('server', 'تعذر استيراد الملف الآن. حاول مرة أخرى.', 500);
  }
}
