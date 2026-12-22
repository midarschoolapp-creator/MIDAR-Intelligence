'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export type NavItem = { label: string; href: string };

function isActive(pathname: string, href: string): boolean {
  if (href === '/dashboard') return pathname === '/dashboard';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname() ?? '';
  return (
    <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4" aria-label="أقسام لوحة القيادة">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={
              active
                ? 'flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700'
                : 'flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 transition hover:bg-soft hover:text-navy-900'
            }
          >
            <span
              aria-hidden
              className={active ? 'h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500' : 'h-1.5 w-1.5 shrink-0 rounded-full bg-transparent'}
            />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname() ?? '';
  return (
    <nav className="no-scrollbar flex gap-2 overflow-x-auto px-3 py-2.5 text-[13px]" aria-label="أقسام لوحة القيادة">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={
              active
                ? 'shrink-0 rounded-full bg-brand-600 px-4 py-2 font-semibold text-white'
                : 'shrink-0 rounded-full border border-line bg-white px-4 py-2 text-ink-700'
            }
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}