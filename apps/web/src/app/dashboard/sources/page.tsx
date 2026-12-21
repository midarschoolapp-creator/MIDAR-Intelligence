import type { Metadata } from 'next';
import { enabledSourceDefinitions, YEMEN_GOVERNORATES } from '@madar/sources';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getSourcesOverview } from '@/lib/sources';
import SourcesPanel from './SourcesPanel';

export const metadata: Metadata = { title: 'مصادر البيانات — Madar Intelligence' };
export const dynamic = 'force-dynamic';

const ACCESS_LABELS: Record<string, string> = {
  api: 'واجهة برمجية / تنزيل مباشر',
  public_html: 'صفحات عامة',
  manual_import: 'استيراد يدوي',
  official_file: 'ملف رسمي',
};

const STATUS_LABELS: Record<string, string> = {
  succeeded: 'نجح',
  failed: 'فشل',
  running: 'قيد التشغيل',
};

function formatDate(d: Date | string | null): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-YE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Aden',
    numberingSystem: 'latn',
  }).format(date);
}

export default async function SourcesPage() {
  const session = await requirePermission('sources:manage');
  const overview = await getSourcesOverview(getDb(), session.tid);
  const runnable = enabledSourceDefinitions()
    .filter((d) => d.id === 'hdx_osm_education' || d.id === 'wikidata_education')
    .map((d) => ({ id: d.id, name: d.name, coverageNote: d.coverageNote }));

  const statCards: Array<[string, number, string]> = [
    ['مؤسسات حقيقية', overview.stats.realOrgs, 'من مصادر مسجلة، ليست تجريبية'],
    ['سجلات تجريبية', overview.stats.sampleOrgs, 'موسومة is_sample ولا تُعرض كحقيقية'],
    ['أدلة موثّقة', overview.stats.verified, 'مصدران مستقلان يتفقان على القيمة'],
    ['أدلة غير موثّقة', overview.stats.unverified, 'مصدر واحد فقط'],
    ['تحتاج مراجعة', overview.stats.needsReview, 'تشابه أسماء أو تعارض'],
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <section>
        <h1 className="text-2xl font-bold text-ink-900">مصادر البيانات</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          محركات جمع المصادر ومحرك التحقق. كل سجل يحمل مصدره وتاريخ جلبه، والتكرار يُدمج، والتعارضات تُعرض
          للمراجعة بدل أن تُخفى.
        </p>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5 lg:gap-4">
        {statCards.map(([label, value, hint]) => (
          <div key={label} className="rounded-2xl border border-black/5 bg-white p-4 lg:p-5">
            <div className="text-xs text-ink-500">{label}</div>
            <div className="mt-1 text-xl font-bold text-navy-900 sm:text-2xl">{value}</div>
            <div className="mt-1 text-[11px] leading-4 text-ink-500">{hint}</div>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-900">
        <strong>تقرير التغطية (صادق):</strong> التغطية الحالية محدودة بما هو متاح في المصادر المفعّلة فقط.
        HDX/OpenStreetMap غير مكتمل (المدن أفضل من الريف، وبعض المعالم بلا اسم)، وWikidata يغطي جزءًا من
        التعليم العالي بلا أرقام تواصل. المؤسسات غير المسجلة في هذه المصادر لا نعرف بوجودها، ولا ندّعي تغطية
        كاملة. المصادر التي لا تسمح بالاستخراج الآلي تظهر أدناه مع سبب عدم تفعيلها.
      </section>

      <SourcesPanel adapters={runnable} governorates={[...YEMEN_GOVERNORATES]} />

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-ink-900">سجل المصادر وسياساتها</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-right text-sm">
            <thead className="text-xs text-ink-500">
              <tr className="border-b border-black/5">
                <th className="py-2 pe-3 font-medium">المصدر</th>
                <th className="py-2 pe-3 font-medium">الوصول</th>
                <th className="py-2 pe-3 font-medium">الترخيص</th>
                <th className="py-2 pe-3 font-medium">الحالة</th>
                <th className="py-2 pe-3 font-medium">آخر تشغيل</th>
                <th className="py-2 font-medium">الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              {overview.adapters.map((a) => (
                <tr key={a.id} className="border-b border-black/5 align-top last:border-0">
                  <td className="py-3 pe-3">
                    <div className="font-semibold text-ink-900">{a.name}</div>
                    {a.url ? (
                      <a
                        href={a.url}
                        target="_blank"
                        rel="noreferrer"
                        dir="ltr"
                        className="mt-1 block break-all text-xs text-brand-600 underline"
                      >
                        {a.url}
                      </a>
                    ) : null}
                    <p className="mt-1 text-xs leading-5 text-ink-500">{a.coverageNote}</p>
                  </td>
                  <td className="py-3 pe-3 text-xs text-ink-700">{ACCESS_LABELS[a.access] ?? a.access}</td>
                  <td className="py-3 pe-3 text-xs text-ink-700">{a.license ?? '—'}</td>
                  <td className="py-3 pe-3">
                    {a.enabled ? (
                      <span className="rounded-full bg-brand-50 px-2 py-1 text-xs text-brand-700">مفعّل</span>
                    ) : (
                      <div>
                        <span className="rounded-full bg-black/5 px-2 py-1 text-xs text-ink-500">غير مفعّل</span>
                        {a.disabledReason ? (
                          <p className="mt-1 text-xs leading-5 text-ink-500">{a.disabledReason}</p>
                        ) : null}
                      </div>
                    )}
                  </td>
                  <td className="py-3 pe-3 text-xs text-ink-700">
                    <div>{formatDate(a.lastRunAt)}</div>
                    {a.lastStatus ? (
                      <span
                        className={
                          a.lastStatus === 'succeeded'
                            ? 'text-brand-700'
                            : a.lastStatus === 'failed'
                              ? 'text-red-700'
                              : 'text-ink-500'
                        }
                      >
                        {STATUS_LABELS[a.lastStatus] ?? a.lastStatus}
                      </span>
                    ) : null}
                    {a.lastError ? <p className="mt-1 text-[11px] text-red-700">{a.lastError}</p> : null}
                  </td>
                  <td className="py-3 text-xs text-ink-700">
                    <div>{a.totalRecords} سجلًا</div>
                    <div>{a.totalCreated} مؤسسة جديدة</div>
                    <div>{a.totalRuns} تشغيلًا</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-ink-900">آخر تشغيلات الجمع</h2>
        {overview.runs.length === 0 ? (
          <p className="text-sm text-ink-500">لا توجد تشغيلات بعد. شغّل مصدرًا من الأعلى.</p>
        ) : (
          <div className="overflow-x-auto">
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
                  <th className="py-2 pe-3 font-medium">مراجعة</th>
                  <th className="py-2 pe-3 font-medium">تعارض</th>
                  <th className="py-2 font-medium">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {overview.runs.map((r) => (
                  <tr key={r.id} className="border-b border-black/5 last:border-0">
                    <td className="py-2 pe-3 text-ink-700">{formatDate(r.startedAt)}</td>
                    <td className="py-2 pe-3 font-mono text-[11px] text-ink-700" dir="ltr">
                      {r.adapterId}
                    </td>
                    <td className="py-2 pe-3 text-ink-700">
                      {String(r.query.governorate ?? '—')}
                      {r.query.district ? ` / ${String(r.query.district)}` : ''}
                    </td>
                    <td className="py-2 pe-3">{r.recordsSeen}</td>
                    <td className="py-2 pe-3">{r.recordsTaken}</td>
                    <td className="py-2 pe-3">{r.recordsCreated}</td>
                    <td className="py-2 pe-3">{r.recordsMatched}</td>
                    <td className="py-2 pe-3">{r.needsReview}</td>
                    <td className="py-2 pe-3">{r.conflicts}</td>
                    <td
                      className={
                        r.status === 'succeeded'
                          ? 'py-2 text-brand-700'
                          : r.status === 'failed'
                            ? 'py-2 text-red-700'
                            : 'py-2 text-ink-500'
                      }
                    >
                      {STATUS_LABELS[r.status] ?? r.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
