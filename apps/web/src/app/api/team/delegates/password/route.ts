import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { can, hashPassword } from '@madar/core';
import { memberships, users } from '@madar/db';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

function generatePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  let out = '';
  for (const b of bytes) out += chars[b % chars.length];
  return `${out}-${Math.floor(1000 + Math.random() * 9000)}`;
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'users:manage')) {
    return jsonError('forbidden', 'لا تملك صلاحية إدارة المستخدمين.', 403);
  }

  let body: { userId?: unknown };
  try {
    body = (await request.json()) as { userId?: unknown };
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }
  const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
  if (!userId) return jsonError('missing', 'معرّف المستخدم مطلوب.', 400);

  const db = getDb();
  const [delegate] = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .innerJoin(memberships, eq(memberships.userId, users.id))
    .where(and(eq(users.id, userId), eq(memberships.tenantId, session.tid), eq(memberships.role, 'sales')))
    .limit(1);
  if (!delegate) return jsonError('not_found', 'المندوب غير موجود في مساحة العمل.', 404);

  const password = generatePassword();
  const passwordHash = await hashPassword(password);
  await db.update(users).set({ passwordHash }).where(eq(users.id, userId));

  return NextResponse.json({ ok: true, name: delegate.name, password });
}