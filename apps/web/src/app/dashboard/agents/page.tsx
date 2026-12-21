import type { Metadata } from 'next';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getActivityData } from '@/lib/queries';

export const metadata: Metadata = { title: 'الوكلاء والمهام — Madar Intelligence' };
export const dynamic = 'force-dynamic';

const AGENT_LABELS: Record<string, string> = {
  discovery: 'وكيل الاكتشاف',
  verification: 'وكيل التحقق',
  analysis: 'وكيل التحليل',
  sales: 'وكيل المبيعات',
  bi: 'وكيل ذكاء الأعمال',
  supervisor: 'المنسق',
};

function formatDate(d: Date | null): string {
  if (!d) return '—';
  return new Intl.DateTimeFormat('ar-YE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Aden',
    numberingSystem: 'latn',
  }).format(d);
}

export default async function AgentsPage() {
  const session = await requirePermission('agents:run');
  const data = await getActivityData(getDb(), session.tid);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-ink-900">الوكلاء والمهام</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          سجل تشغيلات الوكلاء من العقل المركزي (أوامر المحادثة والتحليل). المحرك محلي بقواعد معلنة، وتكلفة كل تشغيل
          مسجلة في قاعدة البيانات.
        </p>
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="text-lg font-bold text-ink-900">عدد التشغيلات لكل وكيل</h2>
        {data.byAgent.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">لم يُشغَّل أي وكيل بعد.</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            {data.byAgent.map((a) => (
              <span key={a.agentKey} className="rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-brand-700">
                {AGENT_LABELS[a.agentKey] ?? a.agentKey}: {Number(a.n)}
              </span>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="text-lg font-bold text-ink-900">آخر تشغيلات الوكلاء</h2>
        {data.runs.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">لا توجد تشغيلات.</p>
        ) : (
          <>
            {/* بطاقات الجوال */}
            <ul className="mt-3 space-y-2 md:hidden">
              {data.runs.map((r) => (
                <li key={r.id} className="rounded-xl border border-line bg-surface p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink-900">{AGENT_LABELS[r.agentKey] ?? r.agentKey}</span>
                    <span className={r.status === 'succeeded' ? 'text-brand-700' : r.status === 'failed' ? 'text-red-700' : 'text-ink-500'}>
                      {r.status === 'succeeded' ? 'نجح' : r.status === 'failed' ? 'فشل' : 'قيد التشغيل'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-ink-500">
                    <span>
                      النموذج: <span dir="ltr" className="font-mono text-[11px] text-ink-700">{r.model ?? '—'}</span>
                    </span>
                    <span>التكلفة: {Number(r.costUsd ?? 0).toFixed(2)}$</span>
                  </div>
                  <div className="mt-1 text-ink-500">البداية: {formatDate(r.startedAt)}</div>
                </li>
              ))}
            </ul>

            <div className="mt-3 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[680px] text-right text-xs">
              <thead className="text-ink-500">
                <tr className="border-b border-black/5">
                  <th className="py-2 pe-3 font-medium">الوكيل</th>
                  <th className="py-2 pe-3 font-medium">الحالة</th>
                  <th className="py-2 pe-3 font-medium">النموذج</th>
                  <th className="py-2 pe-3 font-medium">التكلفة</th>
                  <th className="py-2 pe-3 font-medium">البداية</th>
                  <th className="py-2 font-medium">النهاية</th>
                </tr>
              </thead>
              <tbody>
                {data.runs.map((r) => (
                  <tr key={r.id} className="border-b border-black/5 last:border-0">
                    <td className="py-2 pe-3 text-ink-900">{AGENT_LABELS[r.agentKey] ?? r.agentKey}</td>
                    <td
                      className={
                        r.status === 'succeeded'
                          ? 'py-2 pe-3 text-brand-700'
                          : r.status === 'failed'
                            ? 'py-2 pe-3 text-red-700'
                            : 'py-2 pe-3 text-ink-500'
                      }
                    >
                      {r.status === 'succeeded' ? 'نجح' : r.status === 'failed' ? 'فشل' : 'قيد التشغيل'}
                    </td>
                    <td className="py-2 pe-3 font-mono text-[11px] text-ink-500" dir="ltr">
                      {r.model ?? '—'}
                    </td>
                    <td className="py-2 pe-3 text-ink-700">{Number(r.costUsd ?? 0).toFixed(2)}$</td>
                    <td className="py-2 pe-3 text-ink-500">{formatDate(r.startedAt)}</td>
                    <td className="py-2 text-ink-500">{formatDate(r.finishedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="text-lg font-bold text-ink-900">المهام (jobs)</h2>
        {data.jobs.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">
            لا توجد مهام مجدولة مسجلة. تشغيلات المصادر مسجلة في صفحة «مصادر البيانات»، وتشغيلات الوكلاء أعلاه.
          </p>
        ) : (
          <>
            <ul className="mt-3 space-y-2 md:hidden">
              {data.jobs.map((j) => (
                <li key={j.id} className="rounded-xl border border-line bg-surface p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span dir="ltr" className="font-mono text-[11px] text-ink-700">{j.kind}</span>
                    <span className="text-ink-700">{j.status}</span>
                  </div>
                  <div className="mt-1 text-ink-500">أُنشئت: {formatDate(j.createdAt)}</div>
                </li>
              ))}
            </ul>
            <div className="mt-3 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[600px] text-right text-xs">
              <thead className="text-ink-500">
                <tr className="border-b border-black/5">
                  <th className="py-2 pe-3 font-medium">النوع</th>
                  <th className="py-2 pe-3 font-medium">الحالة</th>
                  <th className="py-2 pe-3 font-medium">أُنشئت</th>
                  <th className="py-2 font-medium">انتهت</th>
                </tr>
              </thead>
              <tbody>
                {data.jobs.map((j) => (
                  <tr key={j.id} className="border-b border-black/5 last:border-0">
                    <td className="py-2 pe-3 font-mono text-[11px] text-ink-700" dir="ltr">
                      {j.kind}
                    </td>
                    <td className="py-2 pe-3 text-ink-700">{j.status}</td>
                    <td className="py-2 pe-3 text-ink-500">{formatDate(j.createdAt)}</td>
                    <td className="py-2 text-ink-500">{formatDate(j.finishedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
