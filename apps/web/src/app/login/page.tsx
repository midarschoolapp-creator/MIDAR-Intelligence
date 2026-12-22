import type { Metadata } from 'next';
import MidarMark from '@/components/MidarMark';

export const metadata: Metadata = { title: 'تسجيل الدخول — Madar Intelligence' };

const ERROR_MESSAGES: Record<string, string> = {
  missing: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.',
  invalid: 'بيانات الدخول غير صحيحة.',
  no_workspace: 'لا توجد مساحة عمل مرتبطة بهذا الحساب. تواصل مع مالك المنصة.',
  server: 'تعذر إكمال الدخول الآن. تحقق من إعداد قاعدة البيانات.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const errorMessage = error ? (ERROR_MESSAGES[error] ?? ERROR_MESSAGES.server) : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <MidarMark size={64} className="rounded-2xl shadow-lg" />
          <div className="mt-3 text-lg font-bold text-navy-900">Madar Intelligence</div>
          <div className="text-xs text-ink-500">منظومة ذكاء أعمال من مدار SCHOOL</div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-[0_2px_4px_rgba(15,26,51,0.04),0_30px_70px_-30px_rgba(15,26,56,0.35)]">
          <section className="p-7 sm:p-8">
            <div className="mb-1 text-xs font-semibold text-brand-600">تسجيل الدخول</div>
            <h1 className="text-xl font-bold text-navy-900">مرحبًا بك في Madar Intelligence</h1>
            <p className="mt-2 text-sm text-ink-500">أدخل بريدك الإلكتروني وكلمة المرور للوصول إلى لوحة القيادة.</p>

            <form method="post" action="/api/auth/login" className="mt-6 space-y-4">
              {errorMessage ? (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {errorMessage}
                </p>
              ) : null}

              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink-700">
                  البريد الإلكتروني
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  dir="ltr"
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-black/10 bg-white px-4 py-2.5 text-left text-ink-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                />
              </div>

              <div>
                <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-ink-700">
                  كلمة المرور
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  dir="ltr"
                  className="w-full rounded-xl border border-black/10 bg-white px-4 py-2.5 text-left text-ink-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-brand-600 px-4 py-2.5 font-semibold text-white shadow-sm transition hover:bg-brand-700"
              >
                تسجيل الدخول
              </button>
            </form>

            <p className="mt-4 text-center text-xs leading-5 text-ink-500">
              نسيت كلمة المرور؟ تواصل مع مالك المنصة لإعادة تعيينها.
            </p>
            <p className="mt-2 text-center text-[11px] leading-5 text-ink-400">
              الحسابات تُنشأ من إدارة المنصة. هذه البيئة مستقلة تمامًا عن قاعدة بيانات مدار SCHOOL.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}