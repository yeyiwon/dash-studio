'use client';
// 랜딩·공개 페이지 공용 조각. 그림은 모두 편집기와 같은 렌더러(WidgetView·DashboardRenderer)로 그린다 — 스크린샷이 아니다.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CollectionId, ColorKey, Project, WidgetInstance, WidgetType } from '@/shared-types';
import { WidgetView, DashboardRenderer } from '@/dashboard-renderer/DashboardRenderer';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import { DEFAULT_STYLE, resolveTheme } from '@/theme-engine';
import { resolveView, type RenderView } from '@/canvas';
import './landing.css';

/** 컨테이너 너비를 재는 훅 */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export interface MiniSeed {
  type: WidgetType;
  variant: string;
  color: ColorKey;
  design: CollectionId;
  title?: string;
  data?: Record<string, unknown>;
}

/** 미리보기용 제목·데이터. 'new widget' 같은 기본 제목 대신 실제로 쓸 법한 이름을 보여 준다 */
const SAMPLE: Partial<Record<WidgetType, { title: string; data?: Record<string, unknown> }>> = {
  kpi: { title: '이번 달 매출' },
  bar: { title: '월별 주문' },
  area: { title: '방문자 추이' },
  line: { title: '이번 주와 지난 주' },
  donut: { title: '채널 구성', data: { segments: [{ label: '직접', value: 52_000_000 }, { label: '파트너', value: 31_000_000 }, { label: '온라인', value: 17_000_000 }] } },
  progress: { title: '분기 목표' },
  gauge: { title: '예산 집행' },
  treemap: { title: '제품별 매출' },
  waterfall: { title: '손익 흐름' },
  status: { title: '운영 현황' },
  variance: { title: '부문별 목표 대비' },
};

export function makeWidget(s: MiniSeed, id = `${s.type}-${s.variant}-${s.design}`): WidgetInstance {
  const base = WIDGET_REGISTRY[s.type].create();
  const sample = SAMPLE[s.type];
  return {
    id,
    type: s.type,
    importance: 2,
    ...base,
    variant: s.variant,
    title: s.title ?? sample?.title ?? base.title,
    data: { ...base.data, ...sample?.data, ...s.data },
    style: { ...base.style, color: s.color, design: s.design },
    placement: { size: 'auto' },
  } as WidgetInstance;
}

const CANVAS_THEME = resolveTheme({ themeId: 'pearl-report', style: DEFAULT_STYLE });

/** 위젯 하나를 실제 크기(bw×bh)로 그리고 컨테이너 너비에 맞춰 축소한다 */
export function MiniWidget({ seed, bw = 620, bh = 300, label }: { seed: MiniSeed; bw?: number; bh?: number; label?: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const widget = useMemo(() => makeWidget(seed), [seed]);
  const s = w / bw;
  return (
    <div ref={ref} className="ld-mini" style={{ aspectRatio: `${bw} / ${bh}` }} role="img" aria-label={label ?? `${WIDGET_REGISTRY[seed.type].label} 위젯 미리보기`}>
      {w > 0 ? (
        <div style={{ width: bw, height: bh, transform: `scale(${s})`, transformOrigin: '0 0', position: 'absolute', left: 0, top: 0 }} aria-hidden>
          <WidgetView widget={widget} width={bw} height={bh} theme={CANVAS_THEME} collection={seed.design} />
        </div>
      ) : null}
    </div>
  );
}

/** 대시보드 전체를 컨테이너 너비에 맞춰 그린다. mode='edit'이면 배치 변화가 움직임으로 보인다 */
export function ScaledDashboard({ project, view, animate = false, label }: { project: Project; view?: RenderView; animate?: boolean; label: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const v = view ?? resolveView(project, 'edit');
  const s = w / v.output.width;
  return (
    <div ref={ref} className="ld-dash" style={{ aspectRatio: `${v.output.width} / ${v.output.height}` }} role="img" aria-label={label}>
      {w > 0 ? (
        <div style={{ width: v.output.width, height: v.output.height, transform: `scale(${s})`, transformOrigin: '0 0', pointerEvents: 'none', position: 'absolute', left: 0, top: 0 }} aria-hidden>
          <DashboardRenderer project={project} view={v} mode={animate ? 'edit' : 'export'} />
        </div>
      ) : null}
    </div>
  );
}

export function Mark({ size = 22 }: { size?: number }) {
  // 네 칸 중 한 칸이 커진 위젯 격자
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="12" height="12" rx="3.5" fill="currentColor" />
      <rect x="16" y="2" width="6" height="6" rx="2" fill="currentColor" opacity="0.55" />
      <rect x="16" y="10" width="6" height="12" rx="2" fill="currentColor" opacity="0.8" />
      <rect x="2" y="16" width="12" height="6" rx="2" fill="currentColor" opacity="0.4" />
    </svg>
  );
}

const NAV = [
  { href: '/templates', label: '템플릿' },
  { href: '/collections', label: '디자인 컬렉션' },
  { href: '/pricing', label: '무료 이용' },
  { href: '/privacy', label: '데이터 처리' },
];

export function SiteNav({ current }: { current?: string }) {
  return (
    <header className="ld-nav">
      <a href="/" className="ld-logo" aria-label="DASH STUDIO 홈">
        <Mark />
        <span>DASH STUDIO</span>
      </a>
      <nav aria-label="사이트">
        {NAV.map((n) => (
          <a key={n.href} href={n.href} aria-current={current === n.href ? 'page' : undefined}>
            {n.label}
          </a>
        ))}
      </nav>
      <a className="ld-btn primary small" href="/app" data-testid="nav-start">
        바로 만들기
      </a>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="ld-foot">
      <div className="ld-foot-brand">
        <Mark size={18} />
        <b>DASH STUDIO</b>
        <span>위젯 대시보드 편집기</span>
      </div>
      <nav aria-label="바닥글">
        <a href="/app">편집기</a>
        <a href="/templates">템플릿</a>
        <a href="/collections">디자인 컬렉션</a>
        <a href="/pricing">무료 이용 안내</a>
        <a href="https://github.com/yeyiwon/dash-studio/issues" target="_blank" rel="noopener noreferrer">
          문의·피드백 (GitHub)
        </a>
        <a href="/privacy">개인정보 처리방침(초안)</a>
        <a href="/terms">이용약관(초안)</a>
      </nav>
      <p>베타 서비스입니다. 작업 내용은 사용하는 브라우저에만 저장되며, 브라우저 데이터를 지우면 함께 사라집니다. 중요한 작업은 내 프로젝트에서 백업 파일로 내려받아 두세요.</p>
    </footer>
  );
}

export function Page({ children, current }: { children: ReactNode; current?: string }) {
  return (
    <div className="ld">
      <a className="ld-skip" href="#main">
        본문으로 건너뛰기
      </a>
      <SiteNav current={current} />
      <main id="main">{children}</main>
      <SiteFooter />
    </div>
  );
}
