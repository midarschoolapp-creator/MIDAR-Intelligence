import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { ROLE_LABELS } from '@madar/core';
import { users } from '@madar/db';
import { requireSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import PasswordForm from './PasswordForm';

export const metadata: Metadata = { title: 'الحساب — Madar Intelligence' };
export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const session = await requireSession();
  const [user] = await getDb()
    .select({ email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, session.sub))
    .limit(1);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-ink-900">الحساب وكلمة المرور</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          {user ? `${user.name} — ${user.email}` : 'حسابك'} — الدور: {ROLE_LABELS[session.role]}
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-lg font-bold text-ink-900">تغيير كلمة المرور</h2>
        <PasswordForm />
        <p className="mt-3 max-w-md text-xs leading-6 text-ink-500">
          كلمات المرور تُخزَّن مجزّأة (PBKDF2-SHA256) ولا تُعرض في أي شاشة. بعد التغيير استخدم كلمة المرور الجديدة في
          الدخول القادم.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-lg font-bold text-ink-900">تسجيل الخروج</h2>
        <form method="post" action="/api/auth/logout">
          <button
            type="submit"
            className="rounded-xl border border-line px-4 py-2 text-sm font-medium text-ink-700 transition hover:bg-soft"
          >
            تسجيل الخروج
          </button>
        </form>
      </section>
    </div>
  );
}