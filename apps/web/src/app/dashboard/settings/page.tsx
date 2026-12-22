import type { Metadata } from 'next';
import Link from 'next/link';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getSettingsData } from '@/lib/queries';

export const metadata: Metadata = { title: 'الإعدادات والتكاليف — Madar Intelligence' };
export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const session = await requirePermission('settings:manage');
  const data = await getSettingsData(getDb(), session.tid);
  const budgetRaw = Number(process.env.BRAIN_DAILY_BUDGET_USD ?? 5);
  const budget = Number.isFinite(budgetRaw) && budgetRaw > 0 ? budgetRaw : 5;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-ink-900">الإعدادات والتكاليف</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          ملخص التكاليف وحد الاستخدام. كل شيء يعمل على الخطة المجانية من Cloudflare (Workers + D1) بدون أي مزوّد
          خارجي مدفوع.
        </p>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {[
          ['تكلفة اليوم', `${data.todayUsd.toFixed(2)}$`, `${data.todayCalls} عملية مسجلة اليوم`],
          ['الحد اليومي', `${budget}$`, 'BRAIN_DAILY_BUDGET_USD (متغير العامل)'],
          ['المؤسسات', data.orgs, `المستخدمون في المساحة: ${data.users}`],
          ['المصادر والموافقات', `${data.sources} / ${data.approvals}`, 'مصادر مسجلة / طلبات موافقة'],
        ].map(([label, value, hint]) => (
          <div key={String(label)} className="rounded-2xl border border-black/5 bg-white p-4 lg:p-5">
            <div className="text-xs text-ink-500">{label}</div>
            <div className="mt-1 text-xl font-bold text-navy-900 sm:text-2xl">{value}</div>
            <div className="mt-1 text-[11px] leading-4 text-ink-500">{hint}</div>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="text-lg font-bold text-ink-900">تفصيل التكاليف حسب المزوّد</h2>
        {data.costRows.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">لا توجد عمليات مسجلة بعد.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-right text-sm">
              <thead className="text-xs text-ink-500">
                <tr className="border-b border-black/5">
                  <th className="py-2 pe-3 font-medium">المزوّد</th>
                  <th className="py-2 pe-3 font-medium">النموذج</th>
                  <th className="py-2 pe-3 font-medium">العمليات</th>
                  <th className="py-2 pe-3 font-medium">رموز الدخل/الخرج</th>
                  <th className="py-2 font-medium">التكلفة</th>
                </tr>
              </thead>
              <tbody>
                {data.costRows.map((c, i) => (
                  <tr key={`${c.provider}-${c.model}-${i}`} className="border-b border-black/5 last:border-0">
                    <td className="py-2 pe-3 font-mono text-xs text-ink-700" dir="ltr">
                      {c.provider}
                    </td>
                    <td className="py-2 pe-3 font-mono text-xs text-ink-700" dir="ltr">
                      {c.model ?? '—'}
                    </td>
                    <td className="py-2 pe-3 text-ink-700">{Number(c.calls)}</td>
                    <td className="py-2 pe-3 text-xs text-ink-500">
                      {Number(c.tokensIn)} / {Number(c.tokensOut)}
                    </td>
                    <td className="py-2 font-semibold text-ink-900">{Number(c.cost).toFixed(2)}$</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="text-lg font-bold text-ink-900">الأمان والتشغيل</h2>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-ink-700">
          <li>• الجلسات موقّعة (HMAC-SHA256) في كوكي httpOnly، وكلمات المرور مجزّأة (PBKDF2-SHA256).</li>
          <li>• سر الجلسات ورمز Cloudflare لا يظهران في أي شاشة ولا في المستودع.</li>
          <li>• كل إجراء حساس يحتاج صلاحية في الخادم، والإجراءات الخارجية تحتاج موافقة بشرية ولا تُرسل تلقائيًا.</li>
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/dashboard/account" className="rounded-lg border border-brand-100 bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-100">
            تغيير كلمة المرور
          </Link>
          <Link href="/dashboard/approvals" className="rounded-lg border border-brand-100 bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-100">
            طابور الموافقات
          </Link>
          <Link href="/dashboard/reports" className="rounded-lg border border-brand-100 bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-100">
            التقارير والتكاليف
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="text-lg font-bold text-ink-900">حسابك</h2>
        <p className="mt-2 text-sm text-ink-700">
          الدور الحالي: {session.role === 'owner' ? 'المالك' : session.role} — مساحة العمل:{' '}
          <span className="font-mono text-xs" dir="ltr">
            {session.tid}
          </span>
        </p>
      </section>
    </div>
  );
}
