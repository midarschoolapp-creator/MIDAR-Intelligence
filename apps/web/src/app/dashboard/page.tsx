import type { Metadata } from 'next';
import { permissionsFor, ROLE_LABELS, can } from '@madar/core';
import { requireSession } from '@/lib/auth';

export const metadata: Metadata = { title: 'لوحة القيادة — Madar Intelligence' };

const STAGE_ITEMS = [
  { title: 'هيكل المشروع المستقل', done: true },
  { title: 'مخطط قاعدة البيانات (Cloudflare D1 + Drizzle)', done: true },
  { title: 'الأدوار والصلاحيات', done: true },
  { title: 'تسجيل الدخول وسجل التدقيق', done: true },
  { title: 'ربط قاعدة بيانات حقيقية والنشر على Cloudflare', done: true },
  { title: 'العقل المركزي ومحادثة الأوامر العربية', done: true },
  { title: 'الوكلاء المتخصصون (5 وكلاء + منسق)', done: true },
  { title: 'أدوات محددة مسبقًا بدون SQL حر', done: true },
  { title: 'سجل تشغيلات الوكلاء والتكلفة', done: true },
  { title: 'محركات جمع المصادر وسياسة robots وحدود المعدل', done: true },
  { title: 'استيراد CSV/Excel يدوي مع معاينة قبل الاستيراد', done: true },
  { title: 'محرك التحقق: دمج التكرار ودرجة الثقة والتعارضات', done: true },
  { title: 'اختبار على محافظة واحدة وتقرير تغطية صادق', done: true },
  { title: 'ملفات المؤسسات في الواجهة مع الحقائق ومصادرها', done: true },
  { title: 'درجة ملاءمة قابلة للتفسير (madar-fit-v1) بأسباب وأدلة', done: true },
  { title: 'احتياجات محتملة وفرص مقترحة موسومة كاستنتاج', done: true },
  { title: 'اختبار التحليل على مؤسسات حقيقية', done: true },
];

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const session = await requireSession();
  const { denied } = await searchParams;
  const permissions = permissionsFor(session.role);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      {denied ? (
        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          لا تملك صلاحية الوصول إلى الصفحة المطلوبة.
        </p>
      ) : null}

      <section>
        <h1 className="text-2xl font-bold text-ink-900">لوحة القيادة</h1>
        <p className="mt-2 text-sm text-ink-500">
          مرحبًا بك في مساحة العمل. هذه الصفحة تعرض حالة مشروع Madar Intelligence (المرحلة الخامسة مكتملة).
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-black/5 bg-white p-5">
          <div className="text-xs text-ink-500">الدور</div>
          <div className="mt-1 text-lg font-bold text-ink-900">{ROLE_LABELS[session.role]}</div>
          <div className="mt-1 text-xs text-ink-500">تُفرض الصلاحيات في الخادم</div>
        </div>
        <div className="rounded-2xl border border-black/5 bg-white p-5">
          <div className="text-xs text-ink-500">مساحة العمل</div>
          <div className="mt-1 font-mono text-xs text-ink-900" dir="ltr">
            {session.tid}
          </div>
          <div className="mt-1 text-xs text-ink-500">مستقلة عن مدار School</div>
        </div>
        <div className="rounded-2xl border border-black/5 bg-white p-5">
          <div className="text-xs text-ink-500">عدد الصلاحيات</div>
          <div className="mt-1 text-lg font-bold text-ink-900">{permissions.length}</div>
          <div className="mt-1 text-xs text-ink-500">
            {can(session.role, 'agents:run') ? 'يمكنك تشغيل الوكلاء' : 'تشغيل الوكلاء غير متاح لدورك'}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-ink-900">حالة المراحل</h2>
        <ul className="space-y-3">
          {STAGE_ITEMS.map((item) => (
            <li key={item.title} className="flex items-center gap-3 text-sm">
              <span
                className={
                  item.done
                    ? 'flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-brand-700'
                    : 'flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 text-amber-700'
                }
              >
                {item.done ? '✓' : '…'}
              </span>
              <span className={item.done ? 'text-ink-900' : 'text-ink-500'}>{item.title}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="mb-2 text-lg font-bold text-ink-900">العقل المركزي ومصادر البيانات</h2>
        <p className="text-sm leading-6 text-ink-500">
          {can(session.role, 'agents:run')
            ? 'افتح «العقل المركزي» واكتب أمرك بالعربية (مثال: «أعطني تقريرًا عن وضع البيانات»). ولجلب مؤسسات حقيقية من HDX أو Wikidata أو من ملف، افتح «مصادر البيانات».'
            : 'تشغيل الوكلاء متاح لأدوار المالك والمدير والمحلل.'}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {can(session.role, 'sources:manage') ? (
            <a
              href="/dashboard/sources"
              className="inline-block rounded-lg border border-brand-100 bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-100"
            >
              فتح مصادر البيانات
            </a>
          ) : null}
          <a
            href="/dashboard/institutions"
            className="inline-block rounded-lg border border-brand-100 bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-100"
          >
            فتح المؤسسات
          </a>
        </div>
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="mb-3 text-lg font-bold text-ink-900">صلاحياتك</h2>
        <div className="flex flex-wrap gap-2">
          {permissions.map((p) => (
            <span
              key={p}
              dir="ltr"
              className="rounded-full border border-brand-100 bg-brand-50 px-3 py-1 font-mono text-xs text-brand-700"
            >
              {p}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
