import type { Metadata } from 'next';
import Link from 'next/link';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getOpportunitiesData } from '@/lib/queries';

export const metadata: Metadata = { title: 'الفرص — Madar Intelligence' };
export const dynamic = 'force-dynamic';

function formatDate(d: Date): string {
  return new Intl.DateTimeFormat('ar-YE', {
    dateStyle: 'medium',
    timeZone: 'Asia/Aden',
    numberingSystem: 'latn',
  }).format(d);
}

export default async function OpportunitiesPage() {
  const session = await requirePermission('leads:read');
  const rows = await getOpportunitiesData(getDb(), session.tid);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-ink-900">الفرص</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          الفرص هنا فرضيات مقترحة آليًا من تحليل المؤسسات، وليست صفقات مؤكدة. راجع المؤسسة وتحقق ميدانيًا قبل بناء
          أي قرار عليها.
        </p>
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        {rows.length === 0 ? (
          <p className="text-sm text-ink-500">
            لا توجد فرص مقترحة بعد. شغّل تحليل مؤسسة من صفحة «المؤسسات» أو من العقل المركزي («حلل …»).
          </p>
        ) : (
          <>
            {/* بطاقات الجوال */}
            <ul className="space-y-3 md:hidden">
              {rows.map((o) => (
                <li key={o.id} className="rounded-xl border border-line bg-surface p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link href={`/dashboard/institutions/${o.orgId}`} className="font-semibold text-brand-700">
                        {o.orgName}
                      </Link>
                      {o.isSample ? (
                        <span className="ms-2 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-800">تجريبي</span>
                      ) : null}
                    </div>
                    <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
                      {o.confidence}%
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-ink-500">
                    {o.governorate ?? '—'} · {formatDate(o.createdAt)}
                  </div>
                  <p className="mt-2 text-[13px] leading-6 text-ink-700">{o.description}</p>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] text-right text-sm">
              <thead className="text-xs text-ink-500">
                <tr className="border-b border-black/5">
                  <th className="py-2 pe-3 font-medium">المؤسسة</th>
                  <th className="py-2 pe-3 font-medium">المحافظة</th>
                  <th className="py-2 pe-3 font-medium">الفرصة (استنتاج)</th>
                  <th className="py-2 pe-3 font-medium">الثقة</th>
                  <th className="py-2 font-medium">التاريخ</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id} className="border-b border-black/5 align-top last:border-0">
                    <td className="py-3 pe-3">
                      <Link href={`/dashboard/institutions/${o.orgId}`} className="font-semibold text-brand-700 hover:underline">
                        {o.orgName}
                      </Link>
                      {o.isSample ? (
                        <span className="ms-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">تجريبي</span>
                      ) : null}
                    </td>
                    <td className="py-3 pe-3 text-xs text-ink-700">{o.governorate ?? '—'}</td>
                    <td className="py-3 pe-3 text-xs leading-6 text-ink-700">{o.description}</td>
                    <td className="py-3 pe-3">
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
                        {o.confidence}%
                      </span>
                    </td>
                    <td className="py-3 text-xs text-ink-500">{formatDate(o.createdAt)}</td>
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
