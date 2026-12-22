import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { can, hashPassword } from '@madar/core';
import { memberships, recordAudit, users } from '@madar/db';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

/**
 * إنشاء حساب مندوب ضمن حساب المالك (نفس مساحة العمل، دور «مندوب»).
 * يسمح فقط للمستخدم الذي يملك صلاحية users:manage (المالك).
 */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'users:manage')) {
    return jsonError('forbidden', 'لا تملك صلاحية إضافة مناديب.', 403);
  }

  let body: { name?: unknown; email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { name?: unknown; email?: unknown; password?: unknown };
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (name.length < 2 || name.length > 100) {
    return jsonError('bad_name', 'اكتب اسم المندوب (حرفان على الأقل).', 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
    return jsonError('bad_email', 'البريد الإلكتروني غير صالح.', 400);
  }
  if (password.length < 10) {
    return jsonError('weak', 'كلمة المرور يجب أن تكون 10 أحرف على الأقل.', 400);
  }
  if (password.length > 200) {
    return jsonError('too_long', 'كلمة المرور طويلة جدًا.', 400);
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existing) {
      return jsonError('email_taken', 'هذا البريد مستخدم لحساب آخر. اختر بريدًا غيره.', 409);
    }

    const passwordHash = await hashPassword(password);
    const [created] = await db
      .insert(users)
      .values({
        email,
        name,
        passwordHash,
        createdBy: session.sub,
        isActive: true,
      })
      .returning({ id: users.id, name: users.name, email: users.email });

    if (!created) return jsonError('server', 'تعذر إنشاء الحساب الآن.', 500);

    await db.insert(memberships).values({
      tenantId: session.tid,
      userId: created.id,
      role: 'sales',
    });

    await recordAudit(db, {
      tenantId: session.tid,
      actorType: 'user',
      actorId: session.sub,
      action: 'team.delegate_created',
      entityType: 'user',
      entityId: created.id,
      after: { name: created.name, email: created.email, role: 'sales' },
    });

    return NextResponse.json({ ok: true, delegate: created });
  } catch (error) {
    console.error('team_delegate_create_failed', error);
    return jsonError('server', 'تعذر إنشاء حساب المندوب الآن. حاول مرة أخرى.', 500);
  }
}
