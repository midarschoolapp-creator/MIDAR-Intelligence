import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Madar Intelligence — مدار SCHOOL', template: '%s' },
  description: 'منظومة ذكاء أعمال واكتشاف تجاري من مدار SCHOOL',
  applicationName: 'Madar Intelligence',
};

export const viewport: Viewport = {
  themeColor: '#FAF9F5',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
