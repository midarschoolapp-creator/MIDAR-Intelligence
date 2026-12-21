'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function AnalysisButton({
  orgId,
  label = 'تحليل المؤسسة',
  compact = false,
}: {
  orgId: string;
  label?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/analysis/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) {
        setError(data.message ?? 'تعذر إكمال التحليل.');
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
    <div className={compact ? '' : 'mt-4'}>
      <button
        type="button"
        onClick={() => void run()}
        disabled={busy}
        className={
          compact
            ? 'rounded-xl border border-brand-100 bg-brand-50 px-3 py-2 text-[13px] font-semibold text-brand-700 transition hover:bg-brand-100 disabled:opacity-50'
            : 'rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50'
        }
      >
        {busy ? 'جارٍ التحليل…' : label}
      </button>
      {error ? (
        <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
