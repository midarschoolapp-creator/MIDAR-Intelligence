import { can, ROLE_LABELS } from '@madar/core';
import { eq } from 'drizzle-orm';
import { users } from '@madar/db';
import { requireSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import MidarMark from '@/components/MidarMark';
import BottomNav from '@/components/BottomNav';
import { SidebarNav, type NavItem } from '@/components/SidebarNav';

const NAV_SECTIONS: NavItem[] = [
  { label: 'لوحة القيادة', href: '/dashboard' },
  { label: 'العقل المركزي', href: '/dashboard/brain' },
  { label: 'البحث', href: '/dashboard/search' },
  { label: 'المؤسسات', href: '/dashboard/institutions' },
  { label: 'مراجعة بيانات التواصل', href: '/dashboard/research/reviews' },
  { label: 'العملاء المحتملون', href: '/dashboard/leads' },
  { label: 'المناديب', href: '/dashboard/team' },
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
  const navItems = NAV_SECTIONS.filter((i) => i.href !== '/dashboard/team' || can(session.role, 'users:manage'));
  const [me] = await getDb()
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, session.sub))
    .limit(1);
  const initials = (me?.name ?? 'م')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('');

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-l border-line bg-white md:flex">
        <div className="midar-navy flex items-center gap-3 px-5 py-5 text-white">
          <MidarMark size={42} className="shrink-0 rounded-xl shadow-sm" />
          <div className="min-w-0">
            <div className="truncate text-sm font-bold">Madar Intelligence</div>
            <div className="mt-0.5 truncate text-[11px] text-brand-200">منظومة ذكاء أعمال من مدار SCHOOL</div>
          </div>
        </div>
        <div className="flex items-center gap-2 border-b border-line px-5 py-2.5 text-[11px] text-ink-500">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-gold-400" />
          النسخة 0.6 — المرحلة 6
        </div>

        <SidebarNav items={navItems} />

        <div className="border-t border-line px-5 py-4">
          <div className="mb-3 flex items-center justify-between text-xs text-ink-500">
            <span>
              الدور الحالي: <span className="font-semibold text-ink-700">{ROLE_LABELS[session.role]}</span>
            </span>
          </div>
          <form method="post" action="/api/auth/logout">
            <button
              type="submit"
              className="w-full rounded-xl border border-line px-3 py-2 text-sm font-medium text-ink-700 transition hover:bg-soft"
            >
              تسجيل الخروج
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur md:hidden">
          <div className="midar-navy flex items-center justify-between px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <MidarMark size={32} className="rounded-lg" />
              <div>
                <div className="text-sm font-bold leading-tight">Madar Intelligence</div>
                <div className="text-[10px] text-brand-200">من مدار SCHOOL</div>
              </div>
            </div>
            <a
              href="/dashboard/account"
              aria-label="الحساب"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-white/10 text-sm font-bold text-white"
            >
              {initials || 'م'}
            </a>
          </div>
        </header>
        <main className="flex-1 px-4 py-5 pb-24 md:px-10 md:py-8 md:pb-8">{children}</main>
        <BottomNav items={navItems} />
        <footer className="hidden border-t border-line px-4 py-4 text-center text-[11px] text-ink-500 md:block md:px-10">
          Madar Intelligence — منظومة ذكاء أعمال تابعة لمدار SCHOOL · البيانات من مصادرها وتُعرض كما هي
        </footer>
      </div>
    </div>
  );
}
