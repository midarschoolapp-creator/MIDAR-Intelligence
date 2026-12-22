'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function ReviewActions({ evidenceId, canWrite }: { evidenceId: string; canWrite: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<'confirm' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!canWrite) {
    return <span className="text-[11px] text-ink-500">تحتاج صلاحية تعديل للمراجعة</span>;
  }

  async function decide(decision: 'confirm' | 'reject') {
    if (busy) return;
    setBusy(decision);
    setError(null);
    try {
      const res = await fetch('/api/research/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ evidenceId, decision }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) {
        setError(data.message ?? 'تعذر تسجيل القرار.');
        return;
      }
      router.refresh();
    } catch {
      setError('تعذر الاتصال بالخادم. حاول مرة أخرى.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void decide('confirm')}
          disabled={busy !== null}
          className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
        >
          {busy === 'confirm' ? 'جارٍ…' : 'تأكيد'}
        </button>
        <button
          type="button"
          onClick={() => void decide('reject')}
          disabled={busy !== null}
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
        >
          {busy === 'reject' ? 'جارٍ…' : 'رفض'}
        </button>
      </div>
      {error ? <p role="alert" className="text-[11px] text-red-700">{error}</p> : null}
    </div>
  );
}

export function RecheckButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/research/recheck', { method: 'POST' });
      const data = (await res.json()) as { count?: number; message?: string };
      if (!res.ok) {
        setMessage(data.message ?? 'تعذر البحث.');
        return;
      }
      setMessage(data.count ? `تم البحث عن ${data.count} مؤسسة جديدة.` : 'لا توجد مؤسسات جديدة للبحث عنها.');
      router.refresh();
    } catch {
      setMessage('تعذر الاتصال بالخادم. حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <button
        type="button"
        onClick={() => void run()}
        disabled={busy}
        className="rounded-xl border border-brand-200 bg-white px-4 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-50 disabled:opacity-50"
      >
        {busy ? 'جارٍ البحث… قد يستغرق دقيقة' : 'ابحث عن 5 مدارس جديدة'}
      </button>
      {message ? <p className="text-[11px] text-ink-500">{message}</p> : null}
    </div>
  );
}
