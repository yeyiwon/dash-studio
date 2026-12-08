import type { NextConfig } from 'next';

const dev = process.env.NODE_ENV !== 'production';

// 사용자 데이터는 브라우저 밖으로 나가지 않는다 → 외부로 연결할 곳이 없으므로 connect-src는 자기 자신만 허용.
// Next.js의 하이드레이션 인라인 스크립트와 React 인라인 스타일 때문에 'unsafe-inline'은 남긴다(nonce 도입은 후속 과제).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''} https://vercel.live`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' data: blob:${dev ? ' ws:' : ''} https://vercel.live`,
  "worker-src 'self' blob:",
  'frame-src https://vercel.live',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
