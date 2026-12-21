import type { Metadata } from 'next';
import { permissionsFor, ROLE_LABELS, can } from '@madar/core';
import { requireSession } from '@/lib/auth';

export const metadata: Metadata = { title: 'لوحة القيادة' };

const STAGE_ITEMS = [
  { title: 'هيكل المشروع المستقل', done: true },
  { title: 'مخطط قاعدة البيانات (Cloudflare D1 + Drizzle)', done: true },
  { title: 'الأدوار والصلاحيات', done: true },
  { title: 'تسجيل الدخول وسجل التدقيق', done: true },
  { title: 'ربط قاعدة بيانات حقيقية والنشر على Cloudflare', done: true },
  { title: 'العقل المركزي ومحادثة الأوامر العربية', done: true },
  { title: 'الوكلاء المتخصصون (8 وكلاء + منسق)', done: true },
  { title: 'أدوات محددة مسبقًا بدون SQL حر', done: true },
  { title: 'سجل تشغيلات الوكلاء والتكلفة', done: true },
  { title: 'تغيير كلمة المرور', done: true },
  { title: 'شاشة قرار الموافقات (قبول/رفض)', done: true },
  { title: 'سجل المصادر وسياسة robots وحدود المعدل', done: true },
  { title: 'محركات الجمع: HDX GeoJSON وWikidata واستيراد CSV/Excel', done: true },
  { title: 'محرك التحقق من المصادر (مصدر واحد غير متحقق، مصدران متحقق)', done: true },
  { title: 'وكيل المنافسين (تحليل المنافسين والأسعار المنشورة)', done: true },
  { title: 'وكيل اكتشاف الاحتياجات (فرص بيع مع درجة ثقة)', done: true },
  { title: 'وكيل المتابعة (خط المبيعات والمتابعات)', done: true },
  { title: 'صفحات المؤسسات والعملاء المحتملين والفرص', done: true },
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
    <div className="mx-auto max-w-5xl space-y-6">
      {denied ? (
        <p role="alert" className="alert-warning">
          لا تملك صلاحية الوصول إلى الصفحة المطلوبة.
        </p>
      ) : null}

      <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-l from-navy-950 via-navy-900 to-[#0e4f5c] px-6 py-7 text-white shadow-card-lg sm:px-8">
        <div aria-hidden="true" className="pointer-events-none absolute -top-20 -start-16 h-56 w-56 rounded-full bg-brand-500/25 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -end-10 h-56 w-56 rounded-full bg-accent-500/15 blur-3xl" />
        <div className="relative">
          <span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium text-brand-50">
            مدار SCHOOL — Madar Intelligence
          </span>
          <h1 className="mt-3 text-2xl font-bold sm:text-3xl">لوحة القيادة</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/75">
            مرحبًا بك في مساحة العمل. هذه الصفحة تعرض حالة مساحة العمل.
          </p>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5">
          <div className="text-xs text-ink-500">الدور</div>
          <div className="mt-1 text-lg font-bold text-navy-900">{ROLE_LABELS[session.role]}</div>
          <div className="mt-1 text-xs text-ink-500">تُفرض الصلاحيات في الخادم</div>
        </div>
        <div className="card p-5">
          <div className="text-xs text-ink-500">مساحة العمل</div>
          <div className="mt-1.5 inline-block max-w-full truncate rounded-lg bg-soft px-2 py-1 font-mono text-[11px] text-ink-700" dir="ltr">
            {session.tid}
          </div>
          <div className="mt-2 text-xs text-ink-500">مستقلة عن نظام مدار School</div>
        </div>
        <div className="card p-5">
          <div className="text-xs text-ink-500">عدد الصلاحيات</div>
          <div className="mt-1 text-lg font-bold text-navy-900">{permissions.length}</div>
          <div className="mt-1 text-xs text-ink-500">
            {can(session.role, 'agents:run') ? 'يمكنك تشغيل الوكلاء' : 'تشغيل الوكلاء غير متاح لدورك'}
          </div>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="mb-4 text-lg font-bold text-navy-900">حالة المراحل</h2>
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {STAGE_ITEMS.map((item) => (
            <li key={item.title} className="flex items-center gap-2.5 rounded-xl bg-soft/70 px-3 py-2 text-sm">
              <span
                className={
                  item.done
                    ? 'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700'
                    : 'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-50 text-xs font-bold text-accent-700'
                }
              >
                {item.done ? '✓' : '…'}
              </span>
              <span className={item.done ? 'text-ink-900' : 'text-ink-500'}>{item.title}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="card p-6">
          <h2 className="mb-2 text-lg font-bold text-navy-900">العقل المركزي</h2>
          <p className="text-sm leading-6 text-ink-500">
            {can(session.role, 'agents:run')
              ? 'افتح صفحة «العقل المركزي» من القائمة واكتب أمرك بالعربية (مثال: «أعطني تقريرًا عن وضع البيانات»).'
              : 'تشغيل الوكلاء متاح لأدوار المالك والمدير والمحلل.'}
          </p>
          {can(session.role, 'agents:run') ? (
            <a href="/dashboard/brain" className="mt-3 inline-block text-sm font-semibold text-brand-600 hover:text-brand-700">
              فتح العقل المركزي ←
            </a>
          ) : null}
        </div>

        <div className="card p-6">
          <h2 className="mb-2 text-lg font-bold text-navy-900">مصادر البيانات والموافقات</h2>
          <p className="text-sm leading-6 text-ink-500">
            {can(session.role, 'sources:manage')
              ? 'افتح «مصادر البيانات» لتشغيل HDX وWikidata ورفع ملف CSV/Excel. وافتح «الموافقات» لقبول أو رفض المسودات، و«تغيير كلمة المرور» لتغيير كلمة مرورك.'
              : 'المصادر والموافقات متاحة لأدوار المالك والمدير والمحلل. يمكنك تغيير كلمة مرورك من «تغيير كلمة المرور».'}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
            {can(session.role, 'sources:manage') ? (
              <a href="/dashboard/sources" className="text-brand-600 hover:text-brand-700">
                مصادر البيانات ←
              </a>
            ) : null}
            {can(session.role, 'approvals:decide') ? (
              <a href="/dashboard/approvals" className="text-brand-600 hover:text-brand-700">
                الموافقات ←
              </a>
            ) : null}
            <a href="/dashboard/account" className="text-brand-600 hover:text-brand-700">
              تغيير كلمة المرور ←
            </a>
          </div>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="mb-3 text-lg font-bold text-navy-900">صلاحياتك</h2>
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
