import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: '舞蹈服饰 ERP',
    template: '%s | 舞蹈服饰 ERP',
  },
  description: '面向舞蹈服饰类目的跨境电商 ERP 管理系统',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="antialiased">{children}</body>
    </html>
  );
}
