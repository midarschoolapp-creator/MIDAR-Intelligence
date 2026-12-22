import type { Metadata } from 'next';
import Link from 'next/link';
import { ORG_TYPE_LABELS } from '@madar/agents';
import { YEMEN_GOVERNORATES } from '@madar/sources';
import { can } from '@madar/core';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { listInstitutions } from '@/lib/institutions';
import AnalysisButton from './AnalysisButton';
import EmptyState from '@/components/EmptyState';

export const metadata: Metadata = { title: 'المؤسسات — Madar Intelligence' };
export const dynamic = 'force-dynamic';

const ORG_TYPES = [
  'school',
  'university',
  'institute',
  'training_center',
  'language_center',
  'quran_center',
  'nursery',
  'academy',
  'other',
] as const;

function scoreBadge(score: number | null): string {
  if (score === null) return 'text-ink-500';
  if (score >= 70) return 'text-brand-700';
  if (score >= 40) return 'text-amber-700';
  return 'text-red-700';
}

export default async function InstitutionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; governorate?: string; type?: string }>;
}) {
  const session = await requirePermission('organizations:read');
  const params = await searchParams;
  const q = (params.q ?? '').trim();
  const governorate = (params.governorate ?? '').trim();
  const type = (params.type ?? '').trim();
  const canWrite = can(session.role, 'organizations:write');

  const rows = await listInstitutions(getDb(), session.tid, {
    q: q || undefined,
    governorate: governorate || undefined,
    type: type || undefined,
    limit: 100,
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-ink-900">المؤسسات</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          المؤسسات المسجلة في قاعدة البيانات من مصادرها. ما لم يُجمع من المصادر لا يظهر هنا، والقائمة ليست
          حصرًا لكل المؤسسات في اليمن.
        </p>
      </section>

      <form
        method="get"
        action="/dashboard/institutions"
        className="grid gap-3 rounded-2xl border border-black/5 bg-white p-4 sm:grid-cols-4"
      >
        <div className="sm:col-span-2">
          <label htmlFor="q" className="mb-1 block text-xs text-ink-500">
            بحث بالاسم
          </label>
          <input
            id="q"
            name="q"
            type="text"
            defaultValue={q}
            placeholder="مثال: بيرزاهر"
            className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500"
          />
        </div>
        <div>
          <label htmlFor="governorate" className="mb-1 block text-xs text-ink-500">
            المحافظة
          </label>
          <select
            id="governorate"
            name="governorate"
            defaultValue={governorate}
            className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500"
          >
            <option value="">الكل</option>
            {YEMEN_GOVERNORATES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="type" className="mb-1 block text-xs text-ink-500">
            النوع
          </label>
          <select
            id="type"
            name="type"
            defaultValue={type}
            className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500"
          >
            <option value="">الكل</option>
            {ORG_TYPES.map((t) => (
              <option key={t} value={t}>
                {ORG_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2 sm:col-span-4">
          <button
            type="submit"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            تطبيق الفلتر
          </button>
          <Link href="/dashboard/institutions" className="rounded-lg border border-black/10 px-4 py-2 text-sm text-ink-700 hover:bg-black/5">
            مسح
          </Link>
          <span className="ms-auto text-xs text-ink-500">النتائج: {rows.length}</span>
        </div>
      </form>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        {rows.length === 0 ? (
          <EmptyState
            title="لا توجد مؤسسات مطابقة"
            description="جرّب مسح الفلتر، أو ابدأ بجمع البيانات."
            actionLabel="ابدأ"
            actionHref="/dashboard/search"
          />
        ) : (
          <>
            {/* بطاقات الجوال */}
            <ul className="space-y-3 md:hidden">
              {rows.map((o) => (
                <li key={o.id} className="rounded-xl border border-line bg-surface p-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/dashboard/institutions/${o.id}`} className="font-semibold leading-6 text-brand-700">
                      {o.name}
                    </Link>
                    {o.score === null ? (
                      <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] text-ink-500">لم يُحلَّل</span>
                    ) : (
                      <span className={`shrink-0 text-sm font-bold ${scoreBadge(o.score)}`}>{o.score}/100</span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-500">
                    <span>{ORG_TYPE_LABELS[o.type as keyof typeof ORG_TYPE_LABELS] ?? o.type}</span>
                    <span>·</span>
                    <span>{o.governorate ?? '—'}</span>
                    {o.district ? (
                      <>
                        <span>·</span>
                        <span>{o.district}</span>
                      </>
                    ) : null}
                    {o.isSample ? (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-800">بيانات تجريبية</span>
                    ) : null}
                    {o.conflictCount > 0 ? (
                      <span className="rounded bg-red-50 px-1.5 py-0.5 text-[11px] text-red-700">{o.conflictCount} تعارض</span>
                    ) : null}
                  </div>
                  <div className="mt-1.5 text-xs text-ink-700">
                    قنوات التواصل: {o.contactsCount} · أدلة موثّقة: {o.verifiedCount}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <a
                      href={`/dashboard/institutions/${o.id}`}
                      className="flex-1 rounded-xl border border-line bg-white px-3 py-2 text-center text-sm font-medium text-ink-700"
                    >
                      فتح الملف
                    </a>
                    {canWrite && o.score === null ? <AnalysisButton orgId={o.id} label="تحليل" compact /> : null}
                  </div>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] text-right text-sm">
              <thead className="text-xs text-ink-500">
                <tr className="border-b border-black/5">
                  <th className="py-2 pe-3 font-medium">المؤسسة</th>
                  <th className="py-2 pe-3 font-medium">النوع</th>
                  <th className="py-2 pe-3 font-medium">المحافظة</th>
                  <th className="py-2 pe-3 font-medium">قنوات التواصل</th>
                  <th className="py-2 pe-3 font-medium">أدلة موثّقة</th>
                  <th className="py-2 pe-3 font-medium">الدرجة</th>
                  <th className="py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id} className="border-b border-black/5 align-middle last:border-0">
                    <td className="py-3 pe-3">
                      <Link href={`/dashboard/institutions/${o.id}`} className="font-semibold text-brand-700 hover:underline">
                        {o.name}
                      </Link>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {o.isSample ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">بيانات تجريبية</span>
                        ) : null}
                        {o.conflictCount > 0 ? (
                          <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] text-red-700">
                            {o.conflictCount} تعارض
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-3 pe-3 text-xs text-ink-700">
                      {ORG_TYPE_LABELS[o.type as keyof typeof ORG_TYPE_LABELS] ?? o.type}
                    </td>
                    <td className="py-3 pe-3 text-xs text-ink-700">
                      {o.governorate ?? '—'}
                      {o.district ? <div className="text-[11px] text-ink-500">{o.district}</div> : null}
                    </td>
                    <td className="py-3 pe-3 text-xs text-ink-700">{o.contactsCount}</td>
                    <td className="py-3 pe-3 text-xs text-ink-700">{o.verifiedCount}</td>
                    <td className="py-3 pe-3 text-sm font-bold">
                      {o.score === null ? (
                        <span className="text-xs font-normal text-ink-500">لم يُحلَّل</span>
                      ) : (
                        <span className={scoreBadge(o.score)}>{o.score}/100</span>
                      )}
                    </td>
                    <td className="py-3 text-xs">
                      <a
                        href={`/dashboard/institutions/${o.id}`}
                        className="rounded-lg border border-black/10 px-2.5 py-1 text-ink-700 hover:bg-black/5"
                      >
                        فتح الملف
                      </a>
                      {canWrite && o.score === null ? (
                        <AnalysisButton orgId={o.id} label="تحليل" compact />
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
        <p className="mt-4 text-xs text-ink-500">
          الدرجة استنتاج آلي من قواعد معلنة (madar-fit-v1) يعتمد على البيانات المتاحة فقط، وليس حكمًا على جودة
          المؤسسة. «لم يُحلَّل» تعني أنه لم يُشغَّل التحليل بعد.
        </p>
      </section>
    </div>
  );
}
