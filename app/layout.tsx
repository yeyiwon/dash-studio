import type { Metadata, Viewport } from 'next';
import './globals.css';
import '@/editor/editor.css';

export const metadata: Metadata = {
  title: 'DASH STUDIO — From data to design.',
  description: '보고용 대시보드를 디자인하고 이미지로 출력하는 편집기',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preload" href="/fonts/PretendardVariable.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
