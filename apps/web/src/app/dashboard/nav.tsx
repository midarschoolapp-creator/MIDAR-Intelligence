'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_SECTIONS: Array<{ label: string; href: string | null }> = [
  { label: 'العقل المركزي', href: '/dashboard/brain' },
  { label: 'لوحة القيادة', href: '/dashboard' },
  { label: 'الموافقات', href: '/dashboard/approvals' },
  { label: 'المؤسسات', href: '/dashboard/institutions' },
  { label: 'العملاء المحتملون', href: '/dashboard/leads' },
  { label: 'المنافسون', href: null },
  { label: 'الفرص', href: '/dashboard/opportunities' },
  { label: 'المبيعات والمتابعة', href: null },
  { label: 'التقارير والتحليلات', href: null },
  { label: 'الوكلاء والمهام', href: null },
  { label: 'مصادر البيانات', href: '/dashboard/sources' },
  { label: 'تغيير كلمة المرور', href: '/dashboard/account' },
  { label: 'الإعدادات والتكاليف', href: null },
];

function isActive(pathname: string, href: string): boolean {
  if (href === '/dashboard') return pathname === '/dashboard' || pathname === '/dashboard/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <>
      {NAV_SECTIONS.map((item) =>
        item.href ? (
          <Link
            key={item.label}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive(pathname, item.href) ? 'page' : undefined}
            className={
              isActive(pathname, item.href)
                ? 'block rounded-xl bg-navy-900 px-3 py-2.5 text-sm font-semibold text-white shadow-[0_8px_18px_-10px_rgba(22,36,74,0.7)]'
                : 'block rounded-xl px-3 py-2.5 text-sm font-medium text-ink-700 transition hover:bg-soft hover:text-navy-900'
            }
          >
            {item.label}
          </Link>
        ) : (
          <div
            key={item.label}
            className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm text-ink-500"
          >
            <span>{item.label}</span>
            <span className="rounded-full bg-soft px-2 py-0.5 text-[10px] font-medium text-ink-500">لاحقًا</span>
          </div>
        ),
      )}
    </>
  );
}

export function MobileMenu() {
  const pathname = usePathname();
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);

  const close = () => {
    if (ref.current) ref.current.open = false;
  };

  return (
    <details ref={ref} className="group">
      <summary
        aria-label="القائمة"
        className="flex cursor-pointer list-none items-center gap-1.5 rounded-xl border border-line-2 bg-white px-3 py-2 text-sm font-medium text-ink-700 select-none [&::-webkit-details-marker]:hidden"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        القائمة
      </summary>
      <nav className="absolute inset-x-3 top-full z-30 mt-2 max-h-[70vh] space-y-1 overflow-y-auto rounded-[18px] border border-line bg-white p-3 shadow-card-lg">
        <NavList onNavigate={close} />
      </nav>
    </details>
  );
}
