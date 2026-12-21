import { Metadata } from 'next';
import link from 'next/link';
import { children } from 'react';
import { NavList, MobileMenu } from './nav';

export const metadata: Metadata = { title: 'MIDAR Intelligence' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head />
      <body className="font-sans">{children}</body>
    </html>
  );
}
