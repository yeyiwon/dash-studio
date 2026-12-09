import type { Metadata, Viewport } from 'next';
import './globals.css';
import '@/editor/editor.css';

const SITE = 'https://dash-studio-theta.vercel.app';
const DESC = '숫자·그래프·표·할 일 위젯을 골라 넣으면 자동으로 배치되는 대시보드 스튜디오. 가입 없이 무료로 쓰고, 데이터는 브라우저 안에서만 처리합니다. PNG·PDF·PPTX로 내보낼 수 있습니다.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'DASH STUDIO — 위젯을 골라 만드는 대시보드', template: '%s — DASH STUDIO' },
  description: DESC,
  applicationName: 'DASH STUDIO',
  keywords: ['대시보드', '대시보드 만들기', '보고서 디자인', 'KPI', '차트', '엑셀 시각화', '인포그래픽', '위젯', '무료'],
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: 'DASH STUDIO',
    locale: 'ko_KR',
    url: SITE,
    title: 'DASH STUDIO — 위젯을 골라 만드는 대시보드',
    description: DESC,
  },
  twitter: { card: 'summary_large_image', title: 'DASH STUDIO — 위젯을 골라 만드는 대시보드', description: DESC },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#E9ECF1' };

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
