import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { can } from '@madar/core';
import { memberships, users } from '@madar/db';
import { requireSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import DelegateForm from './DelegateForm';
import ResetPasswordButton from './ResetPasswordButton';

export const metadata: Metadata = { title: 'المناديب — Madar Intelligence' };
export const dynamic = 'force-dynamic';

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('');
}

export default async function TeamPage() {
  const session = await requireSession();
  if (!can(session.role, 'users:manage')) redirect('/dashboard?denied=1');

  const db = getDb();
  const [me] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, session.sub))
    .limit(1);

  const delegateRows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      isActive: users.isActive,
      createdBy: users.createdBy,
      createdAt: users.createdAt,
    })
    .from(users)
    .innerJoin(memberships, eq(memberships.userId, users.id))
    .where(
      and(
        eq(memberships.tenantId, session.tid),
        eq(memberships.role, 'sales'),
        isNotNull(users.createdBy),
      ),
    )
    .orderBy(desc(users.createdAt))
    .limit(100);

  const ownerIds = Array.from(new Set(delegateRows.map((d) => d.createdBy).filter((v): v is string => Boolean(v))));
  const ownerRows =
    ownerIds.length > 0
      ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, ownerIds))
      : [];
  const ownerNameById = new Map(ownerRows.map((o) => [o.id, o.name]));

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <section className="rounded-2xl bg-brand-50 p-5">
        <h1 className="text-xl font-bold text-ink-900">المناديب</h1>
        <p className="mt-2 text-sm leading-6 text-ink-700">
          أنشئ حسابًا لكل مندوب يعمل معك. يدخل المندوب بحسابه الخاص إلى نفس مساحة العمل، ويرى المؤسسات والعملاء
          المحتملون ويضيف التواصل. لا يستطيع تغيير الإعدادات أو إدارة المستخدمين. يظهر له ترحيب باسمك.
        </p>
        <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-700">
          {delegateRows.length} مندوب مسجل
        </div>
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-5">
        <h2 className="mb-3 text-lg font-bold text-ink-900">إضافة مندوب جديد</h2>
        <DelegateForm />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-ink-900">المناديب المسجلون</h2>
        {delegateRows.length === 0 ? (
          <p className="rounded-2xl border border-black/5 bg-white p-6 text-sm text-ink-500">
            لا يوجد مناديب بعد. أضف أول مندوب من الأعلى.
          </p>
        ) : (
          <ul className="space-y-3">
            {delegateRows.map((d) => (
              <li key={d.id} className="rounded-2xl border border-black/5 bg-white p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">
                    {initials(d.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink-900">{d.name}</span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] ${
                          d.isActive ? 'bg-brand-50 text-brand-700' : 'bg-black/5 text-ink-500'
                        }`}
                      >
                        {d.isActive ? 'نشط' : 'موقوف'}
                      </span>
                    </div>
                    <div className="mt-0.5 break-all text-xs text-ink-500" dir="ltr">
                      {d.email}
                    </div>
                  </div>
                </div>
                <p className="mt-3 rounded-xl bg-surface px-3 py-2 text-xs leading-6 text-ink-700">
                  ترحيب الدخول: «مرحبًا {d.name}، أهلاً بك مندوبًا لدى {ownerNameById.get(d.createdBy ?? '') ?? me?.name ?? 'حسابك'}»
                </p>
                <ResetPasswordButton userId={d.id} name={d.name} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}