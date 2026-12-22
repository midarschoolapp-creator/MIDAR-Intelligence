import type { Metadata } from 'next';
import Link from 'next/link';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { searchWorkspace } from '@/lib/queries';

export const metadata: Metadata = { title: 'البحث — Madar Intelligence' };
export const dynamic = 'force-dynamic';

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const session = await requirePermission('dashboard:read');
  const { q: rawQ } = await searchParams;
  const q = (rawQ ?? '').trim();
  const results = q ? await searchWorkspace(getDb(), session.tid, q) : null;
  const total = results
    ? results.orgs.length + results.opportunities.length + results.competitors.length + results.sources.length
    : 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-ink-900">البحث في مساحة العمل</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          ابحث بالاسم أو المحافظة عن المؤسسات، وكذلك في الفرص المقترحة والمنافسين والمصادر. البحث يعرض ما هو مسجل في
          قاعدة البيانات فقط.
        </p>
      </section>

      <form method="get" action="/dashboard/search" className="flex flex-wrap gap-2 rounded-2xl border border-black/5 bg-white p-4">
        <label htmlFor="q" className="sr-only">
          نص البحث
        </label>
        <input
          id="q"
          name="q"
          type="text"
          defaultValue={q}
          placeholder="مثال: بيرزاهر، صنعاء، مدرسة…"
          className="min-w-0 flex-1 rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500"
        />
        <button type="submit" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
          بحث
        </button>
      </form>

      {!q ? (
        <p className="rounded-2xl border border-black/5 bg-white p-6 text-sm text-ink-500">اكتب كلمة للبحث.</p>
      ) : !results ? null : total === 0 ? (
        <p className="rounded-2xl border border-black/5 bg-white p-6 text-sm text-ink-500">
          لا توجد نتائج مطابقة لـ «{q}».
        </p>
      ) : (
        <div className="space-y-6">
          <p className="text-xs text-ink-500">النتائج: {total}</p>

          {results.orgs.length > 0 ? (
            <section className="rounded-2xl border border-black/5 bg-white p-6">
              <h2 className="text-lg font-bold text-ink-900">المؤسسات ({results.orgs.length})</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {results.orgs.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2">
                    <div>
                      <Link href={`/dashboard/institutions/${o.id}`} className="font-semibold text-brand-700 hover:underline">
                        {o.name}
                      </Link>
                      {o.isSample ? (
                        <span className="ms-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">تجريبي</span>
                      ) : null}
                      <span className="ms-2 text-xs text-ink-500">
                        {o.governorate ?? 'بلا محافظة'} — {o.type}
                      </span>
                    </div>
                    <Link href={`/dashboard/institutions/${o.id}`} className="text-xs font-semibold text-brand-700">
                      فتح الملف ←
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {results.opportunities.length > 0 ? (
            <section className="rounded-2xl border border-black/5 bg-white p-6">
              <h2 className="text-lg font-bold text-ink-900">الفرص ({results.opportunities.length})</h2>
              <ul className="mt-3 space-y-2 text-xs">
                {results.opportunities.map((o) => (
                  <li key={o.id} className="rounded-lg bg-surface px-3 py-2 text-ink-700">
                    <Link href={`/dashboard/institutions/${o.orgId}`} className="font-semibold text-brand-700 hover:underline">
                      {o.orgName}
                    </Link>{' '}
                    — {o.description} (ثقة {o.confidence}%)
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {results.competitors.length > 0 ? (
            <section className="rounded-2xl border border-black/5 bg-white p-6">
              <h2 className="text-lg font-bold text-ink-900">المنافسون ({results.competitors.length})</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {results.competitors.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2">
                    <span className="text-ink-900">{c.name}</span>
                    <Link href="/dashboard/competitors" className="text-xs font-semibold text-brand-700">
                      عرض ←
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {results.sources.length > 0 ? (
            <section className="rounded-2xl border border-black/5 bg-white p-6">
              <h2 className="text-lg font-bold text-ink-900">المصادر ({results.sources.length})</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {results.sources.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2">
                    <span className="text-ink-900">{s.name}</span>
                    <Link href="/dashboard/sources" className="text-xs font-semibold text-brand-700">
                      عرض ←
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
