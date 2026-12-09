import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { scaleLinear } from 'd3-scale';
import type { DashboardTheme } from '@/theme-engine';
import type { WidgetInstance } from '@/shared-types';

export interface WidgetRenderProps<W extends WidgetInstance = WidgetInstance> {
  widget: W;
  width: number;
  height: number;
  theme: DashboardTheme;
}

/** 화면에서 편집 중일 때만 true. 출력(PNG·PDF·PPTX)과 '동작 줄이기'에서는 항상 최종 값을 바로 그린다 */
export const MotionEnv = createContext(false);

/** 숫자가 바뀌면 이전 값에서 새 값으로 짧게 이어 준다 (처음 그릴 때는 바로 최종 값) */
export function useTweened(value: number, ms = 650): number {
  const live = useContext(MotionEnv);
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (!live || !Number.isFinite(value) || from.current === value) {
      from.current = value;
      setShown(value);
      return;
    }
    const a = from.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const v = a + (value - a) * e;
      from.current = v;
      setShown(k >= 1 ? value : v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, live, ms]);
  return live ? shown : value;
}

export const PAD = 28;
export const TITLE_H = 26;

export function WidgetFrame({
  theme,
  title,
  aside,
  children,
  style,
}: {
  theme: DashboardTheme;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const f = theme.frame;
  const titleEl =
    f.titleStyle === 'index' ? (
      // Swiss Editorial: 두꺼운 괘선 + 두 자리 번호 + 자간 넓힌 제목
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, minWidth: 0, fontSize: f.titleSize, fontWeight: f.titleWeight, color: f.titleColor, letterSpacing: '0.01em' }}>
        <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 800 }}>{String(f.index).padStart(2, '0')}</span>
        <span style={{ width: 18, height: 1.5, background: f.titleColor, alignSelf: 'center', flex: 'none' }} />
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</span>
      </div>
    ) : f.titleStyle === 'label' ? (
      // Chromatic·Orbital: 작은 점 + 굵은 라벨
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, fontSize: f.titleSize, fontWeight: f.titleWeight, color: f.titleColor, letterSpacing: '-0.005em' }}>
        <span style={{ width: 7, height: 7, borderRadius: '50%', background: f.titleColor, opacity: 0.9, flex: 'none' }} />
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</span>
      </div>
    ) : (
      <div style={{ fontSize: f.titleSize, fontWeight: f.titleWeight, color: f.titleColor, letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
    );
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: f.background,
        border: f.border,
        borderTop: f.titleStyle === 'index' ? `4px solid ${f.titleColor}` : f.border,
        boxSizing: 'border-box',
        borderRadius: theme.radius.widget,
        boxShadow: theme.shadow.widget,
        padding: PAD,
        paddingTop: f.titleStyle === 'index' ? PAD - 4 : PAD,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        ...style,
      }}
    >
      {f.sheen !== 'none' ? <div aria-hidden style={{ position: 'absolute', inset: 0, background: f.sheen, pointerEvents: 'none' }} /> : null}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, height: TITLE_H, flex: 'none' }}>
        {titleEl}
        {aside ? <div style={{ fontSize: 13, color: theme.color.muted, whiteSpace: 'nowrap', flex: 'none' }}>{aside}</div> : null}
      </div>
      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>{children}</div>
    </div>
  );
}

/** 그래프 토큰 → 막대 모서리 반지름 */
export function barRadius(theme: DashboardTheme, bw: number) {
  return theme.chart.barEnd === 'capsule' ? bw / 2 : theme.chart.barEnd === 'round' ? Math.min(6, bw / 2) : 0;
}

/** 그래프 토큰 → 격자선 속성 (none이면 null) */
export function gridLine(theme: DashboardTheme, isZero: boolean) {
  if (theme.chart.grid === 'none') return isZero ? { stroke: theme.color.hairline } : null;
  return { stroke: theme.color.hairline, strokeDasharray: theme.chart.grid === 'dashed' && !isZero ? '3 5' : undefined };
}

/** 실제 값 범위에서 0을 포함하는 눈금 */
export function valueScale(values: number[], range: [number, number], tickCount = 4) {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const s = scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).nice(tickCount).range(range);
  return { scale: s, ticks: s.ticks(tickCount) };
}

export const tabular: CSSProperties = { fontVariantNumeric: 'tabular-nums', fontFeatureSettings: '"tnum" 1' };

export function EmptyState({ theme, text }: { theme: DashboardTheme; text: string }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: theme.color.muted, fontSize: 14 }}>
      {text}
    </div>
  );
}

/**
 * 크기별 정보 밀도. 위젯은 단순히 확대·축소되지 않고 이 값에 따라 보여줄 정보를 바꾼다.
 *  - compact: 핵심 값만
 *  - regular: 핵심 값 + 비교/보조 정보
 *  - expanded: 추가 그래프·상세 정보
 */
export type Density = 'compact' | 'regular' | 'expanded';
export function densityOf(width: number, height: number): Density {
  if (width < 300 || height < 190) return 'compact';
  if (width >= 520 && height >= 340) return 'expanded';
  return 'regular';
}
