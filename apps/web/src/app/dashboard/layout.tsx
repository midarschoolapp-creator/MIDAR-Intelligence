import { ROLE_LABELS } from '@madar/core';
import { requireSession } from '@/lib/auth';

const NAV_SECTIONS = [
  { label: 'لوحة القيادة', href: '/dashboard' },
  { label: 'العقل المركزي', href: '/dashboard/brain' },
  { label: 'البحث', href: '/dashboard/search' },
  { label: 'المؤسسات', href: '/dashboard/institutions' },
  { label: 'العملاء المحتملون', href: '/dashboard/leads' },
  { label: 'الفرص', href: '/dashboard/opportunities' },
  { label: 'المنافسون', href: '/dashboard/competitors' },
  { label: 'الموافقات', href: '/dashboard/approvals' },
  { label: 'التقارير والتحليلات', href: '/dashboard/reports' },
  { label: 'الوكلاء والمهام', href: '/dashboard/agents' },
  { label: 'مصادر البيانات', href: '/dashboard/sources' },
  { label: 'الإعدادات والتكاليف', href: '/dashboard/settings' },
  { label: 'الحساب', href: '/dashboard/account' },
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
            <div className="text-xs text-ink-500">النسخة 0.6 — المرحلة 6</div>
          </div>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
          {NAV_SECTIONS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="block rounded-lg px-3 py-2 text-sm text-ink-700 transition hover:bg-brand-50 hover:text-brand-700"
            >
              {item.label}
            </a>
          ))}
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
        <header className="border-b border-black/5 bg-white md:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="font-bold text-ink-900">Madar Intelligence</div>
            <form method="post" action="/api/auth/logout">
              <button type="submit" className="rounded-lg border border-black/10 px-3 py-1.5 text-sm text-ink-700">
                خروج
              </button>
            </form>
          </div>
          <nav className="flex gap-1 overflow-x-auto border-t border-black/5 px-3 py-2 text-xs">
            {NAV_SECTIONS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="shrink-0 rounded-full border border-black/10 px-3 py-1.5 text-ink-700"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </header>
        <main className="flex-1 px-4 py-5 md:px-10 md:py-8">{children}</main>
      </div>
    </div>
  );
}
