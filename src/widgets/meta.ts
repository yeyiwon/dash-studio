// 위젯 배치 메타데이터 — React에 의존하지 않는 순수 데이터 (layout-engine이 사용)
// 크기는 그리드 칸이 아니라 실제 픽셀로 정의한다. 그래야 16:9, 1:1, A4 등 어떤 출력 비율에서도
// 같은 기준으로 배치할 수 있다.
import type { SizeClass, WidgetType } from '@/shared-types';

export interface Px {
  w: number;
  h: number;
}

export interface LayoutMeta {
  /** 정보를 편안하게 읽을 수 있는 최소 크기 */
  comfort: Px;
  /** 정보 밀도를 줄여(compact) 겨우 표현 가능한 절대 최소 크기. 이보다 작게는 배치하지 않는다 */
  floor: Px;
  /** 보기 좋은 가로:세로 비율 범위 */
  aspect: [number, number];
  /** 화면 면적 배분 가중치 */
  weight: number;
  /** 자동 정렬 시 우선순위. 클수록 앞(왼쪽 위)에 */
  priority: number;
  /** 자동 정렬 그룹. 0 지표 → 1 차트 → 2 진행 → 3 생산성·시간·콘텐츠 */
  family: 0 | 1 | 2 | 3;
}

export const LAYOUT_META: Record<WidgetType, LayoutMeta> = {
  kpigroup: { comfort: { w: 620, h: 200 }, floor: { w: 340, h: 170 }, aspect: [1.4, 6], weight: 2.2, priority: 29, family: 0 },
  fintable: { comfort: { w: 560, h: 340 }, floor: { w: 400, h: 240 }, aspect: [1, 3], weight: 2.6, priority: 19, family: 1 },
  bubble: { comfort: { w: 480, h: 320 }, floor: { w: 360, h: 250 }, aspect: [1.1, 2.6], weight: 2.3, priority: 17, family: 1 },
  kpi: { comfort: { w: 300, h: 170 }, floor: { w: 230, h: 140 }, aspect: [1.3, 3.2], weight: 1, priority: 30, family: 0 },
  progress: { comfort: { w: 320, h: 150 }, floor: { w: 250, h: 130 }, aspect: [1.8, 6], weight: 1, priority: 12, family: 2 },
  gauge: { comfort: { w: 270, h: 250 }, floor: { w: 220, h: 200 }, aspect: [0.8, 1.7], weight: 1.4, priority: 16, family: 1 },
  donut: { comfort: { w: 330, h: 270 }, floor: { w: 250, h: 220 }, aspect: [0.9, 2.3], weight: 1.8, priority: 18, family: 1 },
  bar: { comfort: { w: 380, h: 270 }, floor: { w: 280, h: 220 }, aspect: [1, 2.6], weight: 2.2, priority: 20, family: 1 },
  area: { comfort: { w: 440, h: 270 }, floor: { w: 320, h: 220 }, aspect: [1.6, 3.6], weight: 2.6, priority: 25, family: 1 },
  line: { comfort: { w: 440, h: 270 }, floor: { w: 320, h: 220 }, aspect: [1.5, 3.6], weight: 2.5, priority: 24, family: 1 },
  stacked: { comfort: { w: 400, h: 280 }, floor: { w: 300, h: 230 }, aspect: [1, 2.8], weight: 2.3, priority: 21, family: 1 },
  heatmap: { comfort: { w: 420, h: 260 }, floor: { w: 320, h: 210 }, aspect: [1.2, 3.2], weight: 2.2, priority: 19, family: 1 },
  variance: { comfort: { w: 460, h: 280 }, floor: { w: 340, h: 200 }, aspect: [1, 3.4], weight: 2.2, priority: 18, family: 1 },
  insight: { comfort: { w: 360, h: 240 }, floor: { w: 260, h: 180 }, aspect: [0.8, 3.2], weight: 1.5, priority: 12, family: 3 },
  waterfall: { comfort: { w: 480, h: 290 }, floor: { w: 340, h: 230 }, aspect: [1.1, 3.4], weight: 2.3, priority: 19, family: 1 },
  treemap: { comfort: { w: 420, h: 280 }, floor: { w: 300, h: 210 }, aspect: [0.9, 2.8], weight: 2.1, priority: 17, family: 1 },
  combo: { comfort: { w: 480, h: 290 }, floor: { w: 340, h: 230 }, aspect: [1.3, 3.6], weight: 2.5, priority: 23, family: 1 },
  status: { comfort: { w: 420, h: 230 }, floor: { w: 280, h: 170 }, aspect: [0.9, 4], weight: 1.8, priority: 15, family: 0 },
  table: { comfort: { w: 420, h: 260 }, floor: { w: 320, h: 200 }, aspect: [1, 3.2], weight: 2.2, priority: 17, family: 1 },
  checklist: { comfort: { w: 300, h: 260 }, floor: { w: 240, h: 200 }, aspect: [0.6, 1.8], weight: 1.4, priority: 14, family: 3 },
  text: { comfort: { w: 280, h: 180 }, floor: { w: 220, h: 140 }, aspect: [0.8, 3.5], weight: 1.1, priority: 8, family: 3 },
  clock: { comfort: { w: 250, h: 220 }, floor: { w: 200, h: 160 }, aspect: [0.9, 2.4], weight: 1, priority: 9, family: 3 },
  calendar: { comfort: { w: 340, h: 330 }, floor: { w: 270, h: 260 }, aspect: [0.8, 1.6], weight: 1.6, priority: 11, family: 3 },
  timeline: { comfort: { w: 420, h: 220 }, floor: { w: 300, h: 180 }, aspect: [1.2, 5], weight: 1.8, priority: 13, family: 3 },
  object3d: { comfort: { w: 360, h: 280 }, floor: { w: 240, h: 200 }, aspect: [0.8, 2.4], weight: 1.6, priority: 14, family: 2 },
  image: { comfort: { w: 260, h: 220 }, floor: { w: 180, h: 160 }, aspect: [0.6, 2.6], weight: 1.5, priority: 7, family: 3 },
};

/** 사용자가 고른 크기(Apple 위젯의 Small/Medium/Large 같은 개념)가 배치에 주는 영향 */
export const SIZE_CLASS: Record<SizeClass, { label: string; weight: number; aspect: [number, number] | null }> = {
  auto: { label: '자동', weight: 1, aspect: null },
  small: { label: 'S', weight: 0.55, aspect: [0.8, 1.35] },
  medium: { label: 'M', weight: 1, aspect: [1.6, 2.8] },
  large: { label: 'L', weight: 2.2, aspect: [0.9, 1.6] },
  wide: { label: 'Wide', weight: 1.7, aspect: [2.8, 7] },
  tall: { label: 'Tall', weight: 1.3, aspect: [0.45, 0.95] },
};

export const SIZE_CLASS_ORDER: SizeClass[] = ['auto', 'small', 'medium', 'large', 'wide', 'tall'];
