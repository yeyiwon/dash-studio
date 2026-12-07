// DASH STUDIO — shared types (project schema v1)
// 데이터(data) · 스타일(style) · 배치(layout)는 서로 다른 필드로 분리한다.

export const SCHEMA_VERSION = 1 as const;

export type WidgetType = 'kpi' | 'area' | 'bar' | 'donut' | 'gauge' | 'progress';

export type LayoutMode = 'balanced' | 'hero' | 'compact';

export type Importance = 1 | 2 | 3;

/** 대시보드 테마 팔레트의 키. 실제 색상값은 theme-engine이 결정한다. */
export type ColorKey = 'ice' | 'amethyst' | 'teal' | 'graphite' | 'coral';

/** 금액 표시 단위. 저장값은 항상 원(KRW) 단위의 원본 숫자다. */
export type CurrencyUnit = 'won' | 'thousand' | 'million' | 'hundredMillion';

export type ValueKind = 'currency' | 'percent' | 'count';

export interface SeriesPoint {
  label: string;
  value: number;
}

// ── 위젯별 데이터 ───────────────────────────────────────────
export interface KpiData {
  kind: ValueKind;
  value: number;
  /** 비교 기준(전월). null이면 증감을 표시하지 않는다. */
  previous: number | null;
  /** 증가가 좋은 지표인가(매출) 나쁜 지표인가(비용). */
  polarity: 'up-good' | 'down-good';
  /** sparkline variant용 최근 추이. 마지막 값은 value와 같아야 한다. */
  series: SeriesPoint[];
  countSuffix?: string;
}

export interface SeriesData {
  kind: ValueKind;
  series: SeriesPoint[];
  countSuffix?: string;
}

export interface DonutData {
  kind: ValueKind;
  segments: SeriesPoint[];
  countSuffix?: string;
}

export interface GaugeData {
  /** 0~100 (%) */
  percent: number;
  caption: string;
}

export interface ProgressData {
  current: number;
  target: number;
  unitLabel: string;
}

export interface WidgetDataMap {
  kpi: KpiData;
  area: SeriesData;
  bar: SeriesData;
  donut: DonutData;
  gauge: GaugeData;
  progress: ProgressData;
}

export interface WidgetStyle {
  color: ColorKey;
  /** 금액 위젯의 표시 단위 */
  currencyUnit: CurrencyUnit;
}

export interface WidgetInstance<T extends WidgetType = WidgetType> {
  id: string;
  type: T;
  variant: string;
  title: string;
  importance: Importance;
  data: WidgetDataMap[T];
  style: WidgetStyle;
}

// ── 배치 ────────────────────────────────────────────────────
export interface LayoutItem {
  widgetId: string;
  x: number; // column 0..11
  y: number; // row 0..ROWS-1
  w: number;
  h: number;
}

export interface LayoutResult {
  mode: LayoutMode;
  items: LayoutItem[];
  /** 어떤 크기로도 출력 영역에 들어가지 못한 위젯 id */
  overflow: string[];
  /** 요청한 배치 방식으로는 공간이 부족해 최소 크기로 다시 배치했는지 */
  usedFallback: boolean;
}

// ── 프로젝트 ────────────────────────────────────────────────
export interface DashboardMeta {
  title: string;
  period: string;
  subtitle: string;
  /** 샘플(Demo) 데이터 표시 */
  showDemoBadge: boolean;
  themeId: 'pearl-report';
}

export interface Project {
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  name: string;
  dashboard: DashboardMeta;
  layoutMode: LayoutMode;
  widgets: WidgetInstance[];
  layout: LayoutResult;
}
