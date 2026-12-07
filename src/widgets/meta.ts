// 위젯 배치 메타데이터 — React에 의존하지 않는 순수 데이터 (layout-engine이 사용)
import type { WidgetType } from '@/shared-types';

export interface Size {
  w: number;
  h: number;
}

export interface LayoutMeta {
  /** 최소 크기 */
  min: Size;
  /** 허용 최대 크기 (min~max 범위가 허용 가능한 크기) */
  max: Size;
  /** 권장 크기 (Balanced) */
  preferred: Size;
  /** 핵심 강조 시 크기 (Hero) */
  hero: Size;
  /** 권장 가로:세로 픽셀 비율 */
  aspect: number;
  /** 기본 우선순위. 클수록 먼저, 크게 배치된다 */
  priority: number;
  /** 배치 띠. 0 = 상단 지표줄, 1 = 차트, 2 = 하단 진행 */
  band: 0 | 1 | 2;
}

export const LAYOUT_META: Record<WidgetType, LayoutMeta> = {
  kpi: { min: { w: 3, h: 2 }, max: { w: 6, h: 3 }, preferred: { w: 3, h: 2 }, hero: { w: 6, h: 3 }, aspect: 2.3, priority: 30, band: 0 },
  gauge: { min: { w: 3, h: 3 }, max: { w: 4, h: 4 }, preferred: { w: 3, h: 3 }, hero: { w: 4, h: 4 }, aspect: 1.2, priority: 16, band: 1 },
  area: { min: { w: 4, h: 3 }, max: { w: 12, h: 6 }, preferred: { w: 6, h: 4 }, hero: { w: 8, h: 6 }, aspect: 2.4, priority: 25, band: 1 },
  bar: { min: { w: 4, h: 3 }, max: { w: 8, h: 6 }, preferred: { w: 4, h: 4 }, hero: { w: 8, h: 6 }, aspect: 1.6, priority: 20, band: 1 },
  donut: { min: { w: 3, h: 3 }, max: { w: 6, h: 6 }, preferred: { w: 4, h: 4 }, hero: { w: 6, h: 6 }, aspect: 1.4, priority: 18, band: 1 },
  progress: { min: { w: 3, h: 2 }, max: { w: 12, h: 3 }, preferred: { w: 4, h: 2 }, hero: { w: 6, h: 2 }, aspect: 4, priority: 12, band: 2 },
};
