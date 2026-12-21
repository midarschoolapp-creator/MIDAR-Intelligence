import type { Metadata } from 'next';
import { ORG_TYPE_LABELS } from '@madar/agents';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getReportsData } from '@/lib/queries';

export const metadata: Metadata = { title: 'التقارير والتحليلات — Madar Intelligence' };
export const dynamic = 'force-dynamic';

const STATUS_LABELS: Record<string, string> = {
  succeeded: 'نجح',
  failed: 'فشل',
  running: 'قيد التشغيل',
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

export default async function ReportsPage() {
  const session = await requirePermission('reports:read');
  const data = await getReportsData(getDb(), session.tid);
  const { base } = data;

  const cards: Array<[string, string | number, string]> = [
    ['مؤسسات حقيقية', base.orgs.real, `تجريبية: ${base.orgs.sample}`],
    ['محلَّلة', base.orgs.scoredOrgs, 'لها درجة ملاءمة'],
    ['قنوات تواصل منشورة', data.contacts, 'هاتف/بريد/موقع مسجلة'],
    ['أدلة موثّقة', base.assertions.verified, 'مصدران يتفقان'],
    ['أدلة غير موثّقة', base.assertions.unverified, 'مصدر واحد'],
    ['تعارضات', base.assertions.conflict, 'تحتاج مراجعة بشرية'],
    ['تحتاج مراجعة', base.assertions.needsReview, 'تشابه أسماء أو تعارض'],
    ['فرص مقترحة', base.opportunities, 'استنتاجات'],
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <section>
        <h1 className="text-2xl font-bold text-ink-900">التقارير والتحليلات</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          تقرير حالة البيانات والتغطية والتكاليف من قاعدة البيانات مباشرة. الأرقام صادقة ولا تشمل ما لم يُجمع.
        </p>
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-900">
        <strong>حدود التغطية:</strong> المصادر المفعّلة هي HDX/OpenStreetMap وWikidata والاستيراد اليدوي فقط.
        التغطية غير مكتملة (المدن أفضل من الريف، وبعض المعالم بلا اسم)، وWikidata يغطي جزءًا من التعليم العالي بلا
        أرقام تواصل. المؤسسات غير المسجلة في هذه المصادر لا نعرف بوجودها، ولا ندّعي تغطية كاملة.
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {cards.map(([label, value, hint]) => (
          <div key={label} className="rounded-2xl border border-black/5 bg-white p-4 lg:p-5">
            <div className="text-xs text-ink-500">{label}</div>
            <div className="mt-1 text-xl font-bold text-navy-900 sm:text-2xl">{value}</div>
            <div className="mt-1 text-[11px] text-ink-500">{hint}</div>
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-black/5 bg-white p-6">
          <h2 className="text-lg font-bold text-ink-900">التغطية حسب المحافظة (مؤسسات حقيقية)</h2>
          {base.orgs.byGovernorate.length === 0 ? (
            <p className="mt-3 text-sm text-ink-500">لا توجد بيانات.</p>
          ) : (
            <table className="mt-3 w-full text-right text-sm">
              <thead className="text-xs text-ink-500">
                <tr className="border-b border-black/5">
                  <th className="py-2 pe-3 font-medium">المحافظة</th>
                  <th className="py-2 font-medium">عدد المؤسسات</th>
                </tr>
              </thead>
              <tbody>
                {base.orgs.byGovernorate.map((g) => (
                  <tr key={g.key} className="border-b border-black/5 last:border-0">
                    <td className="py-2 pe-3 text-ink-700">{g.key}</td>
                    <td className="py-2 font-semibold text-ink-900">{g.n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="rounded-2xl border border-black/5 bg-white p-6">
          <h2 className="text-lg font-bold text-ink-900">المؤسسات حسب النوع</h2>
          {base.orgs.byType.length === 0 ? (
            <p className="mt-3 text-sm text-ink-500">لا توجد بيانات.</p>
          ) : (
            <table className="mt-3 w-full text-right text-sm">
              <thead className="text-xs text-ink-500">
                <tr className="border-b border-black/5">
                  <th className="py-2 pe-3 font-medium">النوع</th>
                  <th className="py-2 font-medium">العدد</th>
                </tr>
              </thead>
              <tbody>
                {base.orgs.byType.map((t) => (
                  <tr key={t.key} className="border-b border-black/5 last:border-0">
                    <td className="py-2 pe-3 text-ink-700">
                      {ORG_TYPE_LABELS[t.key as keyof typeof ORG_TYPE_LABELS] ?? t.key}
                    </td>
                    <td className="py-2 font-semibold text-ink-900">{t.n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="text-lg font-bold text-ink-900">المصادر والتشغيلات</h2>
        {data.sources.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">لا توجد مصادر مسجلة بعد.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-right text-xs">
              <thead className="text-ink-500">
                <tr className="border-b border-black/5">
                  <th className="py-2 pe-3 font-medium">المصدر</th>
                  <th className="py-2 pe-3 font-medium">المعرّف</th>
                  <th className="py-2 pe-3 font-medium">آخر جلب</th>
                </tr>
              </thead>
              <tbody>
                {data.sources.map((s) => (
                  <tr key={s.adapterId} className="border-b border-black/5 last:border-0">
                    <td className="py-2 pe-3 text-ink-700">{s.name}</td>
                    <td className="py-2 pe-3 font-mono text-[11px] text-ink-500" dir="ltr">
                      {s.adapterId}
                    </td>
                    <td className="py-2 text-ink-500">{formatDate(s.lastFetchedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data.runs.length > 0 ? (
          <div className="mt-5 overflow-x-auto">
            <h3 className="mb-2 text-sm font-semibold text-ink-900">آخر التشغيلات</h3>
            <table className="w-full min-w-[760px] text-right text-xs">
              <thead className="text-ink-500">
                <tr className="border-b border-black/5">
                  <th className="py-2 pe-3 font-medium">الوقت</th>
                  <th className="py-2 pe-3 font-medium">المصدر</th>
                  <th className="py-2 pe-3 font-medium">النطاق</th>
                  <th className="py-2 pe-3 font-medium">قرأ</th>
                  <th className="py-2 pe-3 font-medium">دخل</th>
                  <th className="py-2 pe-3 font-medium">جديد</th>
                  <th className="py-2 pe-3 font-medium">مدموج</th>
                  <th className="py-2 pe-3 font-medium">تعارض</th>
                  <th className="py-2 font-medium">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {data.runs.slice(0, 10).map((r) => (
                  <tr key={r.id} className="border-b border-black/5 last:border-0">
                    <td className="py-2 pe-3 text-ink-500">{formatDate(r.startedAt)}</td>
                    <td className="py-2 pe-3 font-mono text-[11px] text-ink-700" dir="ltr">
                      {r.adapterId}
                    </td>
                    <td className="py-2 pe-3 text-ink-700">
                      {String((r.query as Record<string, unknown>)?.governorate ?? '—')}
                    </td>
                    <td className="py-2 pe-3">{r.recordsSeen}</td>
                    <td className="py-2 pe-3">{r.recordsTaken}</td>
                    <td className="py-2 pe-3">{r.recordsCreated}</td>
                    <td className="py-2 pe-3">{r.recordsMatched}</td>
                    <td className="py-2 pe-3">{r.conflicts}</td>
                    <td className={r.status === 'succeeded' ? 'py-2 text-brand-700' : 'py-2 text-red-700'}>
                      {STATUS_LABELS[r.status] ?? r.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-black/5 bg-white p-6">
          <h2 className="text-lg font-bold text-ink-900">الوكلاء</h2>
          {data.agentByKey.length === 0 ? (
            <p className="mt-3 text-sm text-ink-500">لم يُشغَّل أي وكيل بعد.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {data.agentByKey.map((a) => (
                <li key={a.agentKey} className="flex items-center justify-between rounded-lg bg-surface px-3 py-2">
                  <span className="font-mono text-xs text-ink-700" dir="ltr">
                    {a.agentKey}
                  </span>
                  <span className="font-semibold text-ink-900">{Number(a.n)} تشغيل</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-black/5 bg-white p-6">
          <h2 className="text-lg font-bold text-ink-900">التكاليف</h2>
          {data.costByProvider.length === 0 ? (
            <p className="mt-3 text-sm text-ink-500">لا توجد تكاليف مسجلة.</p>
          ) : (
            <table className="mt-3 w-full text-right text-sm">
              <thead className="text-xs text-ink-500">
                <tr className="border-b border-black/5">
                  <th className="py-2 pe-3 font-medium">المزوّد</th>
                  <th className="py-2 pe-3 font-medium">النموذج</th>
                  <th className="py-2 pe-3 font-medium">العمليات</th>
                  <th className="py-2 font-medium">التكلفة</th>
                </tr>
              </thead>
              <tbody>
                {data.costByProvider.map((c, i) => (
                  <tr key={`${c.provider}-${c.model}-${i}`} className="border-b border-black/5 last:border-0">
                    <td className="py-2 pe-3 font-mono text-xs text-ink-700" dir="ltr">
                      {c.provider}
                    </td>
                    <td className="py-2 pe-3 font-mono text-xs text-ink-700" dir="ltr">
                      {c.model ?? '—'}
                    </td>
                    <td className="py-2 pe-3 text-ink-700">{Number(c.calls)}</td>
                    <td className="py-2 font-semibold text-ink-900">{Number(c.cost).toFixed(2)}$</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-3 text-xs text-ink-500">الإجمالي: {base.totalCostUsd.toFixed(2)}$ — لم تُشترَ أي خدمة مدفوعة.</p>
        </section>
      </div>
    </div>
  );
}
