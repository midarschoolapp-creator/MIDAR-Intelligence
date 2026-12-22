'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { NavItem } from './SidebarNav';

function isActive(pathname: string, href: string): boolean {
  if (href === '/dashboard') return pathname === '/dashboard';
  return pathname === href || pathname.startsWith(`${href}/`);
}

const PRIMARY = ['/dashboard', '/dashboard/institutions', '/dashboard/search', '/dashboard/leads'];

const ICONS: Record<string, (props: { className?: string }) => React.ReactElement> = {
  '/dashboard': ({ className }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 11l9-8 9 8" />
      <path d="M5 10v10h14V10" />
    </svg>
  ),
  '/dashboard/institutions': ({ className }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 21V8l9-5 9 5v13" />
      <path d="M9 21v-6h6v6" />
    </svg>
  ),
  '/dashboard/search': ({ className }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </svg>
  ),
  '/dashboard/leads': ({ className }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
};

export default function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname() ?? '';
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const primaryItems = PRIMARY.map((href) => items.find((i) => i.href === href)).filter(Boolean) as NavItem[];
  const moreItems = items.filter((i) => !PRIMARY.includes(i.href));

  return (
    <>
      <nav
        className="fixed bottom-0 inset-x-0 z-30 border-t border-line bg-white/95 backdrop-blur md:hidden"
        aria-label="التنقل السفلي"
      >
        <div className="mx-auto flex max-w-[640px] items-stretch justify-around">
          {primaryItems.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = ICONS[item.href];
            return (
              <a
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-1 flex-col items-center gap-1 px-1 py-2 text-[10px] ${
                  active ? 'text-brand-700' : 'text-ink-500'
                }`}
              >
                {Icon ? <Icon className="h-5 w-5" /> : null}
                <span className="truncate">{item.label}</span>
              </a>
            );
          })}
          {moreItems.length > 0 ? (
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className="flex flex-1 flex-col items-center gap-1 px-1 py-2 text-[10px] text-ink-500"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="5" cy="12" r="1.5" />
                <circle cx="12" cy="12" r="1.5" />
                <circle cx="19" cy="12" r="1.5" />
              </svg>
              <span>المزيد</span>
            </button>
          ) : null}
        </div>
      </nav>

      {moreOpen ? (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label="إغلاق"
            className="absolute inset-0 bg-black/40"
            onClick={() => setMoreOpen(false)}
          />
          <div className="absolute bottom-0 inset-x-0 rounded-t-2xl bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink-900">الأقسام</h2>
              <button type="button" onClick={() => setMoreOpen(false)} className="text-xs text-ink-500">
                إغلاق
              </button>
            </div>
            <ul className="grid grid-cols-2 gap-2">
              {moreItems.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <a
                      href={item.href}
                      className={`block rounded-xl px-3 py-2 text-sm ${
                        active ? 'bg-brand-50 font-semibold text-brand-700' : 'bg-surface text-ink-700'
                      }`}
                    >
                      {item.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}