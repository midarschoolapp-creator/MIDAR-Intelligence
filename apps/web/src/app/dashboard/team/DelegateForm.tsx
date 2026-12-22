'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

function generatePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  let out = '';
  for (const b of bytes) out += chars[b % chars.length];
  return `${out}-${Math.floor(1000 + Math.random() * 9000)}`;
}

export default function DelegateForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const res = await fetch('/api/team/delegates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) {
        setError(data.message ?? 'تعذر إنشاء حساب المندوب.');
        return;
      }
      setSuccess(`تم إنشاء حساب ${name.trim()} (${email.trim().toLowerCase()}). سلّمه البريد وكلمة المرور التي كتبتها.`);
      setName('');
      setEmail('');
      setPassword('');
      router.refresh();
    } catch {
      setError('تعذر الاتصال بالخادم. حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-black/5 bg-white p-5">
      {error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-sm leading-6 text-brand-700">
          {success}
        </p>
      ) : null}

      <div>
        <label htmlFor="delegate-name" className="mb-1 block text-xs text-ink-500">
          اسم المندوب
        </label>
        <input
          id="delegate-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="مثال: أحمد علي"
          required
          minLength={2}
          className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500"
        />
      </div>
      <div>
        <label htmlFor="delegate-email" className="mb-1 block text-xs text-ink-500">
          بريد الدخول
        </label>
        <input
          id="delegate-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="delegate@example.com"
          required
          dir="ltr"
          className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-left text-sm text-ink-900 outline-none focus:border-brand-500"
        />
      </div>
      <div>
        <label htmlFor="delegate-password" className="mb-1 block text-xs text-ink-500">
          كلمة المرور (10 أحرف على الأقل)
        </label>
        <div className="flex gap-2">
          <input
            id="delegate-password"
            type="text"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••"
            required
            minLength={10}
            dir="ltr"
            className="min-w-0 flex-1 rounded-lg border border-black/10 bg-white px-3 py-2 text-left text-sm text-ink-900 outline-none focus:border-brand-500"
          />
          <button
            type="button"
            onClick={() => setPassword(generatePassword())}
            className="shrink-0 rounded-lg border border-black/10 px-3 py-2 text-xs font-medium text-ink-700 hover:bg-black/5"
          >
            توليد
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50 sm:w-auto"
      >
        {busy ? 'جارٍ الإنشاء…' : 'إنشاء حساب المندوب'}
      </button>
    </form>
  );
}
