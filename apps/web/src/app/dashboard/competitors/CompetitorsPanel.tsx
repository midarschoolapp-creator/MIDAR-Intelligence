'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export interface CompetitorCard {
  id: string;
  name: string;
  website: string | null;
  notes: string | null;
  products: Array<{
    id: string;
    name: string;
    priceText: string | null;
    currency: string | null;
    sourceName: string | null;
    publishedAt: string | null;
  }>;
}

function ProductForm({ competitorId, sources }: { competitorId: string; sources: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [priceText, setPriceText] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [sourceId, setSourceId] = useState(sources[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/competitors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'product',
          competitorId,
          name: name.trim(),
          priceText: priceText.trim() || undefined,
          currency: priceText.trim() ? currency : undefined,
          sourceId: sourceId || undefined,
        }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) {
        setError(data.message ?? 'تعذر إضافة المنتج.');
        return;
      }
      setName('');
      setPriceText('');
      router.refresh();
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-2 rounded-xl border border-line bg-surface p-3">
      <div className="text-xs font-semibold text-ink-700">إضافة منتج/سعر منشور</div>
      <div className="grid gap-2 sm:grid-cols-4">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="اسم المنتج/الخدمة"
          aria-label="اسم المنتج"
          className="rounded-xl border border-black/10 bg-white px-3 py-2 text-[13px]"
        />
        <input
          value={priceText}
          onChange={(e) => setPriceText(e.target.value)}
          placeholder="السعر المنشور (نص)"
          aria-label="السعر"
          className="rounded-xl border border-black/10 bg-white px-3 py-2 text-[13px]"
        />
        <input
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
          placeholder="العملة"
          aria-label="العملة"
          className="rounded-xl border border-black/10 bg-white px-3 py-2 text-[13px]"
        />
        <select
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
          aria-label="المصدر"
          className="rounded-xl border border-black/10 bg-white px-3 py-2 text-[13px]"
        >
          <option value="">بلا مصدر</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        disabled={busy || !name.trim()}
        className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {busy ? 'جارٍ الإضافة…' : 'إضافة المنتج'}
      </button>
      {error ? <p className="text-[11px] text-red-700">{error}</p> : null}
    </form>
  );
}

export default function CompetitorsPanel({
  competitors,
  sources,
  canWrite,
}: {
  competitors: CompetitorCard[];
  sources: Array<{ id: string; name: string }>;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addCompetitor(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/competitors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'competitor',
          name: name.trim(),
          website: website.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) {
        setError(data.message ?? 'تعذر إضافة المنافس.');
        return;
      }
      setName('');
      setWebsite('');
      setNotes('');
      router.refresh();
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {canWrite ? (
        <form onSubmit={addCompetitor} className="rounded-2xl border border-black/5 bg-white p-5">
          <h2 className="text-sm font-bold text-ink-900">إضافة منافس</h2>
          <p className="mt-1 text-xs text-ink-500">أدخل فقط معلومات منشورة ولها مصدر تعرفه. لا نخمّن الأسعار أو البيانات.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="اسم المنافس"
              aria-label="اسم المنافس"
              className="rounded-lg border border-black/10 bg-white px-3 py-2 text-sm"
            />
            <input
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="الموقع الإلكتروني (اختياري)"
              aria-label="الموقع الإلكتروني"
              dir="ltr"
              className="rounded-lg border border-black/10 bg-white px-3 py-2 text-sm"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ملاحظات (اختياري)"
              aria-label="ملاحظات"
              className="rounded-lg border border-black/10 bg-white px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="mt-3 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'جارٍ الإضافة…' : 'إضافة المنافس'}
          </button>
          {error ? <p className="mt-2 text-xs text-red-700">{error}</p> : null}
        </form>
      ) : null}

      {competitors.length === 0 ? (
        <p className="rounded-2xl border border-black/5 bg-white p-6 text-sm text-ink-500">
          لا توجد بيانات منافسين مسجلة بعد.
        </p>
      ) : (
        competitors.map((c) => (
          <section key={c.id} className="rounded-2xl border border-black/5 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-ink-900">{c.name}</h3>
                {c.website ? (
                  <a href={c.website} target="_blank" rel="noreferrer" dir="ltr" className="text-xs text-brand-600 underline">
                    {c.website}
                  </a>
                ) : null}
                {c.notes ? <p className="mt-1 text-xs leading-5 text-ink-500">{c.notes}</p> : null}
              </div>
            </div>
            {c.products.length > 0 ? (
              <ul className="mt-3 space-y-1 text-xs text-ink-700">
                {c.products.map((p) => (
                  <li key={p.id} className="rounded-lg bg-surface px-3 py-2">
                    <span className="font-medium text-ink-900">{p.name}</span>
                    {p.priceText ? ` — ${p.priceText}${p.currency ? ` ${p.currency}` : ''}` : ' — السعر غير منشور'}
                    {p.sourceName ? <span className="text-ink-500"> — المصدر: {p.sourceName}</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-ink-500">لا توجد منتجات مسجلة.</p>
            )}
            {canWrite ? <ProductForm competitorId={c.id} sources={sources} /> : null}
          </section>
        ))
      )}
    </div>
  );
}
