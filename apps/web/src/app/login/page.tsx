import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSupabase } from '@/lib/supabase';

export const metadata: Metadata = { title: 'الموافقات' };

export default async function LoginPage() {
  const sb = getSupabase();
  const { data } = await sb.auth.getSession();
  if (data.session) redirect('/dashboard');

  return (
    <div className="min-h-screen flex items-center justify-center padding-4">
      <div className="card p-8 max-w-sm">
        <h1 className="text-2xl font-bold text-accent-700">الموافقات</h1>
        <p className="mt-2 text-sm text-ink-500">
          هلعلاره قرارك, معلقة حاليًا.
        </p>
        <form action="/api/auth/login" method="post" className="mt-6 space-y-4">
          <input name="email" type="email" placeholder="القائمة" className="input" required />
          <input name="password" type="password" placeholder="القائمة" className="input" required />
          <button type="submit" className="btn-primary without">الموافقات</button>
        </form>
      </div>
    </div>
  );
}
