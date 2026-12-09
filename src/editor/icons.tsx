import type { SVGProps } from 'react';

const base = (p: SVGProps<SVGSVGElement>) => ({ width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, ...p });

export const IconUndo = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M5.5 4L2.5 7l3 3" /><path d="M2.5 7h7a4 4 0 010 8h-2" transform="translate(0 -2)" /></svg>
);
export const IconRedo = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M10.5 4l3 3-3 3" /><path d="M13.5 7h-7a4 4 0 000 8h2" transform="translate(0 -2)" /></svg>
);
export const IconSearch = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base({ width: 14, height: 14, ...p })}><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5L14 14" /></svg>
);
export const IconTrash = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" /></svg>
);
export const IconClose = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M4 4l8 8M12 4l-8 8" /></svg>
);
export const IconPlus = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M8 3v10M3 8h10" /></svg>
);
export const IconMinus = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M3 8h10" /></svg>
);
export const IconPanelLeft = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="2" y="2.5" width="12" height="11" rx="2" /><path d="M6 2.5v11" /></svg>
);
export const IconPanelRight = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="2" y="2.5" width="12" height="11" rx="2" /><path d="M10 2.5v11" /></svg>
);
export const IconCapture = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M2 5V3.5A1.5 1.5 0 013.5 2H5M11 2h1.5A1.5 1.5 0 0114 3.5V5M14 11v1.5a1.5 1.5 0 01-1.5 1.5H11M5 14H3.5A1.5 1.5 0 012 12.5V11" /></svg>
);
export const IconDownload = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M8 2.5v8M4.5 7L8 10.5 11.5 7M3 13.5h10" /></svg>
);
export const IconArrowLeft = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M13 8H3M7 4L3 8l4 4" /></svg>
);
/** 뒤로가기: 작고 대칭인 꺾쇠 (실행 취소 화살표와 구분) */
export const IconChevronLeft = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M9.75 3.5L5.25 8l4.5 4.5" /></svg>
);

/** DASH STUDIO 마크: 데이터(막대) → 디자인(원) */
export const IconTable = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="2.5" y="3" width="11" height="10" rx="1.5" /><path d="M2.5 6.5h11M6.5 6.5V13" /></svg>
);
export const IconPlay = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="2" y="3" width="12" height="8.5" rx="1.5" /><path d="M5.5 14h5M8 11.5V14" /></svg>
);
export const IconPalette = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="2.5" y="2.5" width="4.5" height="6" rx="1" /><rect x="9" y="2.5" width="4.5" height="3.5" rx="1" /><rect x="9" y="8" width="4.5" height="5.5" rx="1" /><rect x="2.5" y="10.5" width="4.5" height="3" rx="1" /></svg>
);
/** 앱 아이콘과 같은 마크(파비콘·공유 이미지·소개 페이지와 동일): 네 칸 중 한 칸이 커진 위젯 격자 */
export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="DASH STUDIO">
      <rect width="32" height="32" rx="8" fill="#191C24" />
      <g transform="translate(4 4)" fill="#fff">
        <rect x="2" y="2" width="12" height="12" rx="3.5" />
        <rect x="16" y="2" width="6" height="6" rx="2" opacity="0.55" />
        <rect x="16" y="10" width="6" height="12" rx="2" opacity="0.8" />
        <rect x="2" y="16" width="12" height="6" rx="2" opacity="0.4" />
      </g>
    </svg>
  );
}
export const IconCheck = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M8 1.8l5 2.1v3.7c0 3-2 5.3-5 6.6-3-1.3-5-3.6-5-6.6V3.9l5-2.1z" /><path d="M5.8 7.9l1.6 1.6 3-3.2" /></svg>
);
