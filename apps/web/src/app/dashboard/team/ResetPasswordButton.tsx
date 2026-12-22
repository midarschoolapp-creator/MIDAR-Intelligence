'use client';

import { useState } from 'react';

export default function ResetPasswordButton({ userId, name }: { userId: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function reset() {
    if (busy) return;
    if (!confirm(`إعادة تعيين كلمة مرور ${name}؟`)) return;
    setBusy(true);
    setError(null);
    setPassword(null);
    try {
      const res = await fetch('/api/team/delegates/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const data = (await res.json()) as { message?: string; password?: string };
      if (!res.ok) {
        setError(data.message ?? 'تعذر إعادة التعيين.');
        return;
      }
      setPassword(data.password ?? null);
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-2">
      <button
        type="button"
        onClick={reset}
        disabled={busy}
        className="rounded-xl border border-black/10 px-3 py-1.5 text-xs font-medium text-ink-700 transition hover:bg-black/5 disabled:opacity-50"
      >
        {busy ? 'جارٍ إعادة التعيين…' : 'إعادة تعيين كلمة المرور'}
      </button>
      {error ? <p className="text-[11px] text-red-700">{error}</p> : null}
      {password ? (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-900">
          كلمة المرور الجديدة لـ {name}: <span dir="ltr" className="font-mono font-bold">{password}</span> — سلّمها للمندوب.
        </p>
      ) : null}
    </div>
  );
}