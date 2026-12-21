import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { can, SESSION_COOKIE, verifySession, type Permission, type SessionPayload } from '@madar/core';
import { getAuthSecret } from './env';

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  try {
    return await verifySession(store.get(SESSION_COOKIE)?.value, getAuthSecret());
  } catch {
    // إعداد الخادم ناقص (مثل AUTH_SECRET): لا نعتبر الزائر مسجّلًا.
    return null;
  }
}

/** يحمي الصفحات: إن لم توجد جلسة صالحة يُحوَّل الزائر إلى صفحة الدخول. */
export async function requireSession(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) redirect('/login');
  return session;
}

/** يتحقق من الصلاحية في الخادم قبل عرض الصفحة أو تنفيذ العملية. */
export async function requirePermission(permission: Permission): Promise<SessionPayload> {
  const session = await requireSession();
  if (!can(session.role, permission)) redirect('/dashboard?denied=1');
  return session;
}
