import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  sessionExpiry,
  signSession,
  verifyPassword,
} from '@madar/core';
import { memberships, recordAudit, users } from '@madar/db';
import { getAuthSecret } from '@/lib/env';
import { getDb } from '@/lib/db';

function isJson(request: Request): boolean {
  return (request.headers.get('content-type') ?? '').includes('application/json');
}

function fail(request: Request, code: string, status = 401): NextResponse {
  if (isJson(request)) {
    const messages: Record<string, string> = {
      missing: 'البريد الإلكتروني وكلمة المرور مطلوبان.',
      invalid: 'بيانات الدخول غير صحيحة.',
      no_workspace: 'لا توجد مساحة عمل مرتبطة بهذا الحساب.',
      server: 'تعذر إكمال الدخول الآن.',
    };
    return NextResponse.json({ error: code, message: messages[code] ?? messages.server }, { status });
  }
  const url = new URL('/login', request.url);
  url.searchParams.set('error', code);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    let email = '';
    let password = '';

    if (isJson(request)) {
      const body = (await request.json()) as { email?: unknown; password?: unknown };
      email = typeof body.email === 'string' ? body.email : '';
      password = typeof body.password === 'string' ? body.password : '';
    } else {
      const form = await request.formData();
      email = String(form.get('email') ?? '');
      password = String(form.get('password') ?? '');
    }

    email = email.trim().toLowerCase();
    if (!email || !password) return fail(request, 'missing', 400);

    const db = getDb();
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

    // نفس الرسالة سواء كان البريد غير موجود أو كلمة المرور خاطئة.
    const passwordOk = user ? await verifyPassword(password, user.passwordHash) : false;
    if (!user || !user.isActive || !passwordOk) return fail(request, 'invalid');

    const [membership] = await db
      .select()
      .from(memberships)
      .where(eq(memberships.userId, user.id))
      .limit(1);
    if (!membership) return fail(request, 'no_workspace', 403);

    const token = await signSession(
      {
        sub: user.id,
        tid: membership.tenantId,
        role: membership.role,
        exp: sessionExpiry(),
      },
      getAuthSecret(),
    );

    await recordAudit(db, {
      tenantId: membership.tenantId,
      actorType: 'user',
      actorId: user.id,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
    });

    const response: NextResponse = isJson(request)
      ? NextResponse.json({ ok: true })
      : NextResponse.redirect(new URL('/dashboard', request.url), 303);

    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: SESSION_TTL_SECONDS,
    });
    return response;
  } catch (error) {
    console.error('login_failed', error);
    return fail(request, 'server', 500);
  }
}
