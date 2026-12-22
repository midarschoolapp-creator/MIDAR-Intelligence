'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function ResearchButton({
  orgId,
  label = 'ابدأ التحقيق',
  allowWebsiteInput = false,
}: {
  orgId: string;
  label?: string;
  allowWebsiteInput?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [website, setWebsite] = useState('');

  async function run() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/research/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId, website: website.trim() || undefined }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) {
        setError(data.message ?? 'تعذر إكمال التحقيق.');
        return;
      }
      router.refresh();
    } catch {
      setError('تعذر الاتصال بالخادم. حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full sm:w-auto">
      {allowWebsiteInput ? (
        <label className="mb-2 block text-xs text-ink-700">
          موقع المؤسسة (اختياري)
          <input
            type="url"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://example.edu.ye"
            dir="ltr"
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500"
          />
        </label>
      ) : null}
      <button
        type="button"
        onClick={() => void run()}
        disabled={busy}
        className="w-full rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50 sm:w-auto"
      >
        {busy ? 'جارٍ التحقيق… قد يستغرق حتى دقيقة' : label}
      </button>
      {error ? (
        <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
