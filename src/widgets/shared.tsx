import type { CSSProperties, ReactNode } from 'react';
import { scaleLinear } from 'd3-scale';
import type { DashboardTheme } from '@/theme-engine';
import type { WidgetInstance } from '@/shared-types';

export interface WidgetRenderProps<W extends WidgetInstance = WidgetInstance> {
  widget: W;
  width: number;
  height: number;
  theme: DashboardTheme;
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
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: theme.color.surface,
        borderRadius: theme.radius.widget,
        boxShadow: theme.shadow.widget,
        padding: PAD,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        ...style,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, height: TITLE_H, flex: 'none' }}>
        <div
          style={{
            fontSize: 17,
            fontWeight: 600,
            color: theme.color.ink,
            letterSpacing: '-0.01em',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {title}
        </div>
        {aside ? <div style={{ fontSize: 13, color: theme.color.muted, whiteSpace: 'nowrap', flex: 'none' }}>{aside}</div> : null}
      </div>
      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>{children}</div>
    </div>
  );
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
