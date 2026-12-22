'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { NavItem } from './SidebarNav';

function isActive(pathname: string, href: string): boolean {
  if (href === '/dashboard') return pathname === '/dashboard';
  return pathname === href || pathname.startsWith(`${href}/`);
}

const PRIMARY = ['/dashboard', '/dashboard/institutions', '/dashboard/search', '/dashboard/leads'];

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
            return (
              <a
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[10px] ${
                  active ? 'text-brand-700' : 'text-ink-500'
                }`}
              >
                <span
                  aria-hidden
                  className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-brand-500' : 'bg-transparent'}`}
                />
                <span className="truncate">{item.label}</span>
              </a>
            );
          })}
          {moreItems.length > 0 ? (
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className="flex flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[10px] text-ink-500"
            >
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-transparent" />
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