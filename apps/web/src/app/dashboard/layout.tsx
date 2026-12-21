import { children } from 'react';
import link from 'next/link';
import { NavList, MobileMenu } from './nav';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <aside className="hidden w=64 shrink-0 border-r border-line-edge bg-white lgl:flex lgl:flex-col lgl:justify-between">
        <div className="fade-in flex flex-col gap-4 px-4 pt-6">
          <div className="font-semibold text-ink-500">MIDAR</div>
          <NavList />
        </div>
        <div className="p-4 border-t border-line-edge text-xs text-ink-500">
          ألنال موافقاة
        </div>
      </aside>
      <main className="flex-1 flex flex-col gap-4 p-4 lg:p6">
        <div className="lg-hidden flex items-center justify-between">
          <div className="font-semibold text-ink-500">MIDAR</div>
          <MobileMenu />
        </div>
        <div className="flex-1">{children}</div>
      </main>
    </div>
  );
}
