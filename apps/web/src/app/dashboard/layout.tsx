import { ROLE_LABELS } from '@madar/core';
import { requireSession } from '@/lib/auth';

const NAV_SECTIONS = [
  { label: 'العقل المركزي', href: '/dashboard/brain' },
  { label: 'لوحة القيادة', href: '/dashboard' },
  { label: 'المؤسسات', href: '/dashboard/institutions' },
  { label: 'العملاء المحتملون', href: null },
  { label: 'المنافسون', href: null },
  { label: 'الفرص', href: null },
  { label: 'المبيعات والمتابعة', href: null },
  { label: 'التقارير والتحليلات', href: null },
  { label: 'الوكلاء والمهام', href: null },
  { label: 'مصادر البيانات', href: '/dashboard/sources' },
  { label: 'الإعدادات والتكاليف', href: null },
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 flex-col border-l border-black/5 bg-white md:flex">
        <div className="flex items-center gap-3 border-b border-black/5 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 font-bold text-white">
            م
          </div>
          <div>
            <div className="text-sm font-bold text-ink-900">Madar Intelligence</div>
            <div className="text-xs text-ink-500">النسخة 0.5 — المرحلة 5</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_SECTIONS.map((item) =>
            item.href ? (
              <a
                key={item.label}
                href={item.href}
                className="block rounded-lg bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700"
              >
                {item.label}
              </a>
            ) : (
              <div
                key={item.label}
                className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-ink-500"
              >
                <span>{item.label}</span>
                <span className="rounded bg-black/5 px-1.5 py-0.5 text-[10px] text-ink-500">لاحقًا</span>
              </div>
            ),
          )}
        </nav>

        <div className="border-t border-black/5 px-5 py-4">
          <div className="mb-3 text-xs text-ink-500">
            الدور الحالي: <span className="font-semibold text-ink-700">{ROLE_LABELS[session.role]}</span>
          </div>
          <form method="post" action="/api/auth/logout">
            <button
              type="submit"
              className="w-full rounded-lg border border-black/10 px-3 py-2 text-sm font-medium text-ink-700 transition hover:bg-black/5"
            >
              تسجيل الخروج
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-black/5 bg-white px-6 py-3 md:hidden">
          <div className="font-bold text-ink-900">Madar Intelligence</div>
          <form method="post" action="/api/auth/logout">
            <button type="submit" className="rounded-lg border border-black/10 px-3 py-1.5 text-sm text-ink-700">
              خروج
            </button>
          </form>
        </header>
        <main className="flex-1 px-5 py-6 md:px-10 md:py-8">{children}</main>
      </div>
    </div>
  );
}
