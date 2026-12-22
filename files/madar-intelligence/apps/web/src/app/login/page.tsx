import type { Metadata } from 'next';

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
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-2xl font-bold text-white">
            م
          </div>
          <h1 className="text-2xl font-bold text-ink-900">Madar Intelligence</h1>
          <p className="mt-2 text-sm text-ink-500">منظومة ذكاء الأعمال والاكتشاف التجاري</p>
        </div>

        <form
          method="post"
          action="/api/auth/login"
          className="space-y-5 rounded-2xl border border-black/5 bg-white p-8 shadow-sm"
        >
          {errorMessage ? (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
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
              className="w-full rounded-lg border border-black/10 bg-white px-4 py-2.5 text-left text-ink-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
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
              className="w-full rounded-lg border border-black/10 bg-white px-4 py-2.5 text-left text-ink-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 font-semibold text-white transition hover:bg-brand-700"
          >
            تسجيل الدخول
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-ink-500">
          الحسابات تُنشأ من إدارة المنصة. هذه البيئة مستقلة تمامًا عن مدار School.
        </p>
      </div>
    </main>
  );
}
