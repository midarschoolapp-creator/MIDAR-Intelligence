import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { hashPassword, verifyPassword } from '@madar/core';
import { recordAudit, users } from '@madar/db';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

/** تغيير كلمة مرور المستخدم الحالي بعد التحقق من الكلمة الحالية. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);

  let body: { currentPassword?: unknown; newPassword?: unknown };
  try {
    body = (await request.json()) as { currentPassword?: unknown; newPassword?: unknown };
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }

  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  if (!currentPassword || !newPassword) {
    return jsonError('missing', 'أدخل كلمة المرور الحالية والجديدة.', 400);
  }
  if (newPassword.length < 10) {
    return jsonError('weak', 'كلمة المرور الجديدة يجب أن تكون 10 أحرف على الأقل.', 400);
  }
  if (newPassword.length > 200) return jsonError('too_long', 'كلمة المرور طويلة جدًا.', 400);
  if (newPassword === currentPassword) {
    return jsonError('same', 'اختر كلمة مرور مختلفة عن الحالية.', 400);
  }

  const db = getDb();
  const [user] = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, session.sub))
    .limit(1);
  if (!user) return jsonError('not_found', 'المستخدم غير موجود.', 404);

  const ok = await verifyPassword(currentPassword, user.passwordHash);
  if (!ok) return jsonError('wrong_password', 'كلمة المرور الحالية غير صحيحة.', 401);

  const newHash = await hashPassword(newPassword);
  await db.update(users).set({ passwordHash: newHash }).where(eq(users.id, user.id));

  await recordAudit(db, {
    tenantId: session.tid,
    actorType: 'user',
    actorId: session.sub,
    action: 'auth.password_changed',
    entityType: 'user',
    entityId: user.id,
  });

  return NextResponse.json({ ok: true, message: 'تم تغيير كلمة المرور.' });
}
