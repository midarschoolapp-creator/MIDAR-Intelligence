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
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-4xl overflow-hidden rounded-3xl border border-line bg-white shadow-[0_2px_4px_rgba(15,26,51,0.04),0_30px_70px_-30px_rgba(15,26,56,0.35)]">
        <div className="grid md:grid-cols-[1.05fr_1fr]">
          {/* لوحة الهوية */}
          <section className="midar-navy relative hidden flex-col justify-between p-8 text-white md:flex">
            <div>
              <div className="flex items-center gap-3">
                <MidarMark size={52} className="rounded-2xl shadow-lg" />
                <div>
                  <div className="text-lg font-bold leading-tight">Madar Intelligence</div>
                  <div className="text-xs text-brand-200">منظومة ذكاء أعمال من مدار SCHOOL</div>
                </div>
              </div>
              <h2 className="mt-10 text-2xl font-bold leading-relaxed">
                اكتشف المؤسسات التعليمية،
                <br />
                واعرف احتياجها قبل أن تتصل بها.
              </h2>
              <p className="mt-4 text-sm leading-7 text-white/75">
                نجمع البيانات من مصادرها، نوثّقها ونكشف التعارض، ثم نحسب درجة ملاءمة واضحة لكل مؤسسة مع سببها.
              </p>
            </div>

            <ul className="mt-10 space-y-3 text-sm text-white/85">
              {[
                'كل معلومة لها مصدر وتاريخ تحقق',
                'الاستنتاجات موسومة ولا تُعرض كحقائق',
                'بيانات في Cloudflare ولا شيء يُرسل دون موافقتك',
              ].map((t) => (
                <li key={t} className="flex items-center gap-2.5">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-500/25 text-[11px] text-brand-200">
                    ✓
                  </span>
                  {t}
                </li>
              ))}
            </ul>

            <div className="mt-10 flex items-center gap-2 text-[11px] text-white/55">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-gold-400" />
              نفس هوية مدار SCHOOL — midarschool.com
            </div>
          </section>

          {/* نموذج الدخول */}
          <section className="p-8 sm:p-10">
            <div className="mb-7 flex items-center gap-3 md:hidden">
              <MidarMark size={46} className="shrink-0 rounded-2xl" />
              <div>
                <div className="text-base font-bold leading-tight text-navy-900">Madar Intelligence</div>
                <div className="text-xs text-ink-500">منظومة ذكاء أعمال من مدار SCHOOL</div>
              </div>
            </div>
            <div className="mb-1 text-xs font-semibold text-brand-600">تسجيل الدخول</div>
            <h1 className="text-2xl font-bold text-navy-900">مرحبًا بك في Madar Intelligence</h1>
            <p className="mt-2 text-sm text-ink-500">أدخل بريدك الإلكتروني وكلمة المرور للوصول إلى لوحة القيادة.</p>

            <form method="post" action="/api/auth/login" className="mt-7 space-y-5">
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
                  className="w-full border bg-white px-4 py-2.5 text-left text-ink-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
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
                  className="w-full border bg-white px-4 py-2.5 text-left text-ink-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-brand-600 px-4 py-2.5 font-semibold text-white shadow-sm transition hover:bg-brand-700"
              >
                تسجيل الدخول
              </button>
            </form>

            <p className="mt-6 text-center text-[11px] leading-5 text-ink-500">
              الحسابات تُنشأ من إدارة المنصة. هذه البيئة مستقلة تمامًا عن قاعدة بيانات مدار SCHOOL.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
