import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Madar Intelligence',
  description: 'منظومة ذكاء أعمال واكتشاف تجاري مدعومة بالذكاء الاصطناعي',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
