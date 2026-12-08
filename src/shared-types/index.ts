// DASH STUDIO — shared types (project schema v1)
// 데이터(data) · 스타일(style) · 배치(layout)는 서로 다른 필드로 분리한다.

export const SCHEMA_VERSION = 1 as const;

export type WidgetType =
  | 'kpi'
  | 'kpigroup'
  | 'fintable'
  | 'bubble'
  | 'object3d'
  | 'waterfall'
  | 'treemap'
  | 'combo'
  | 'status'
  | 'variance'
  | 'insight'
  | 'area'
  | 'bar'
  | 'donut'
  | 'gauge'
  | 'progress'
  | 'line'
  | 'stacked'
  | 'heatmap'
  | 'table'
  | 'checklist'
  | 'text'
  | 'clock'
  | 'calendar'
  | 'timeline'
  | 'image';

export type LayoutMode = 'balanced' | 'hero' | 'compact';

export type Importance = 1 | 2 | 3;

/** Apple 위젯처럼 사용자가 고르는 크기. auto면 배치 엔진이 결정한다. */
export type SizeClass = 'auto' | 'small' | 'medium' | 'large' | 'wide' | 'tall';

export interface GridRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 배치에 관한 사용자 의사. 데이터·스타일과 분리된다. */
export interface WidgetPlacement {
  size: SizeClass;
  /** 캔버스에서 직접 크기를 조절했을 때의 희망 크기(그리드 칸). 자동 배치가 최대한 존중한다 */
  span?: { w: number; h: number } | null;
  /** 고정 위치. 같은 그리드(cols×rows)에서만 유효하며, 자동 배치가 이 칸을 건드리지 않는다 */
  pin?: (GridRect & { cols: number; rows: number }) | null;
  /** 크기 고정: 자동 배치에서도 현재 크기를 유지한다 */
  lockSize?: boolean;
}

/** 대시보드 테마 팔레트의 키. 실제 색상값은 theme-engine이 결정한다. */
export type ColorKey = 'ice' | 'amethyst' | 'teal' | 'graphite' | 'coral' | 'lime' | 'orange' | 'yellow' | 'pink';

/** 위젯 디자인 컬렉션. auto = 캔버스 테마의 기본 컬렉션을 따른다 */
export type CollectionId = 'corporate' | 'chromatic' | 'pearl' | 'swiss' | 'orbital' | 'organic' | 'modern';
/** 표면 재질. auto = 컬렉션 기본 재질 */
/**
 * 표면 재질. 컬렉션·그래프 디자인·데이터와 독립이다.
 * 재질 프리셋: flat · matte · soft-depth · frosted · liquid · pearl-iris · smoked · metal · paper
 * 컬렉션 고유 재질(기존): solid(강조색 면) · glass · pearl · dark · soft(종이색) · block
 */
export type MaterialId = 'auto' | 'flat' | 'matte' | 'soft-depth' | 'frosted' | 'liquid' | 'pearl-iris' | 'smoked' | 'metal' | 'paper' | 'solid' | 'glass' | 'pearl' | 'dark' | 'soft' | 'block';

/** 재질 고급 설정 (실제로 렌더러가 쓰는 값만) */
export interface MaterialTune {
  /** 투명도 0~1 (광학 재질) */
  clarity?: number;
  blur?: number;
  refraction?: number;
  reflection?: number;
  thickness?: number;
  dispersion?: number;
  /** 그림자 깊이 0~1 */
  shadow?: number;
  /** 모서리 곡률 px (없으면 컬렉션 값) */
  radius?: number;
}

/** 그래프·글자 고급 설정 (지원하는 위젯에서만 쓰인다) */
export interface GraphicTune {
  /** 선 굵기 px */
  stroke?: number;
  /** 막대 간격 0~0.8 (칸 대비) */
  barGap?: number;
  /** 게이지·진행률 분절 수 */
  segments?: number;
  /** 데이터 포인트 크기 px */
  pointSize?: number;
  /** 데이터 포인트 표시 */
  point?: 'auto' | 'none' | 'dot' | 'ring' | 'highlight' | 'label';
  /** 비교선 */
  refs?: { target?: number | null; average?: boolean; previous?: boolean };
  /** 글자·숫자 배율 0.85~1.25 */
  fontScale?: number;
  /** 내부 여백 배율 0.6~1.6 */
  pad?: number;
  /** 입체 표현 (Dimensional 그래프 디자인): 평면 · 살짝 도톰하게 · 유리·발광 */
  depth?: 'flat' | 'soft' | 'optical';
}

export type DensityId = 'spacious' | 'balanced' | 'compact' | 'presentation';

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
  /** 비교 기준. 기본 전월 */
  basis?: 'mom' | 'yoy' | 'prev' | 'target' | 'budget';
  /** sparkline variant용 최근 추이. 마지막 값은 value와 같아야 한다. */
  series: SeriesPoint[];
  countSuffix?: string;
  /** 아이콘 카드용 업무 아이콘 */
  icon?: BizIcon;
  /** 전년 동기 값 (있으면 전년 대비도 함께 표시) */
  yoy?: number | null;
  /** 목표 값 (원형 게이지 달성률) */
  target?: number | null;
}

export type BizIcon = 'revenue' | 'cost' | 'profit' | 'cash' | 'customer' | 'order' | 'percent' | 'target' | 'time' | 'chart' | 'margin' | 'stock';

/** 여러 KPI를 한 위젯에 */
export interface KpiGroupData {
  items: { label: string; icon: BizIcon; kind: ValueKind; value: number; previous: number | null; yoy?: number | null; polarity: 'up-good' | 'down-good'; countSuffix?: string }[];
}
/** 계층형 보고 표: level 0 = 그룹(자식 합계=소계), level 1 = 항목 */
export interface FinTableData {
  kind: ValueKind;
  planLabel: string;
  polarity: 'up-good' | 'down-good';
  rows: { label: string; level: 0 | 1; actual: number | null; plan: number | null; prior?: number | null }[];
  /** 합계 줄 표시 (기본 true) */
  total?: boolean;
  /** 합계 줄 이름 (손익표면 '영업이익' 등) */
  totalLabel?: string;
  countSuffix?: string;
}
/** 편차 버블: 계획(예산) 규모 × 차이율 × 실적 */
export interface BubbleData {
  kind: ValueKind;
  planLabel: string;
  polarity: 'up-good' | 'down-good';
  items: { label: string; actual: number | null; plan: number | null }[];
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
  /** 0~100 (%). 비율 게이지(ratio)에서는 실제 비율 값(예: 유동비율 152) */
  percent: number;
  caption: string;
  /** 비율 게이지: 축 범위와 주의·양호 경계, 높을수록 좋은지 */
  min?: number;
  max?: number;
  warnAt?: number;
  goodAt?: number;
  direction?: 'up' | 'down';
  unitLabel?: string;
}

export interface ProgressData {
  current: number;
  target: number;
  unitLabel: string;
}

/** 숫자 표: 행 = 계열(선 하나·쌓기 한 층·히트맵 한 줄), 열 = 기간·항목 */
export interface MatrixData {
  kind: ValueKind;
  columns: string[];
  rows: { label: string; values: number[] }[];
  countSuffix?: string;
}

/** 글자 표: 첫 행은 머리글 */
export interface TextTableData {
  columns: string[];
  rows: string[][];
}

export interface ChecklistData {
  items: { text: string; done: boolean }[];
}

export interface TextData {
  text: string;
  /** 보조 문구(출처·서명 등) */
  note: string;
}

export interface ClockData {
  /** IANA 시간대. 비우면 보는 사람의 시간대 */
  timeZone: string;
  label: string;
  hour12: boolean;
}

export interface CalendarData {
  year: number;
  month: number; // 1~12
  /** 표시할 일정: label = 일정 이름, value = 날짜(일) */
  events: SeriesPoint[];
}

export interface ImageData {
  /** data: URL (업로드한 이미지). 외부 URL은 출력 시 CORS 문제로 받지 않는다 */
  src: string;
  fit: 'cover' | 'contain';
  caption: string;
}

/** 실적 vs 계획(목표·예산·전월·전년). 범용 비교 구조 */
export interface VarianceData {
  kind: ValueKind;
  /** 계획 쪽 이름: 목표·예산·전월·전년 등 */
  planLabel: string;
  polarity: 'up-good' | 'down-good';
  items: { label: string; actual: number | null; plan: number | null }[];
  countSuffix?: string;
}
export interface InsightData {
  items: { level: 'good' | 'info' | 'warn' | 'risk'; text: string }[];
}

export interface WaterfallData {
  kind: ValueKind;
  /** 증가가 좋은가 (매출 다리) / 감소가 좋은가 (비용 다리) */
  polarity?: 'up-good' | 'down-good';
  /** total=true 항목은 그때까지의 합계를 그린다 (value는 쓰지 않음) */
  items: { label: string; value: number; total?: boolean }[];
  countSuffix?: string;
}
export interface TreemapData {
  kind: ValueKind;
  series: SeriesPoint[];
  countSuffix?: string;
}
/** 1행 = 막대(왼쪽 축), 2행 = 선(오른쪽 축) */
export interface ComboData extends MatrixData {
  lineKind?: ValueKind;
}
export interface StatusData {
  items: { label: string; status: 'ok' | 'warn' | 'risk' | 'off'; value: string; note: string }[];
}

/** 3D 오브젝트 위젯. data 모드는 값/목표로 채움·밝힘이 바뀌고, decor 모드는 데이터와 무관한 장식이다 */
export interface Object3DData {
  shape: 'capsule' | 'vessel' | 'ring' | 'segments' | 'blocks' | 'sphere' | 'glb';
  mode: 'data' | 'decor';
  value: number;
  target: number;
  unitLabel: string;
  caption: string;
  material: 'glass' | 'metal' | 'matte' | 'pearl';
  /** 회전(도) · 카메라 높이(도) · 확대 배율 */
  rotY: number;
  tilt: number;
  zoom: number;
  light: 'studio' | 'soft' | 'rim';
  /** 가져온 GLB (data URL, 이 브라우저에만 저장) */
  glb?: string;
  glbName?: string;
}

export interface WidgetDataMap {
  kpigroup: KpiGroupData;
  fintable: FinTableData;
  bubble: BubbleData;
  object3d: Object3DData;
  waterfall: WaterfallData;
  treemap: TreemapData;
  combo: ComboData;
  status: StatusData;
  variance: VarianceData;
  insight: InsightData;
  kpi: KpiData;
  area: SeriesData;
  bar: SeriesData;
  donut: DonutData;
  gauge: GaugeData;
  progress: ProgressData;
  line: MatrixData;
  stacked: MatrixData;
  heatmap: MatrixData;
  table: TextTableData;
  checklist: ChecklistData;
  text: TextData;
  clock: ClockData;
  calendar: CalendarData;
  /** 열: 단계 · 일정 · 상태(완료/진행/예정) */
  timeline: TextTableData;
  image: ImageData;
}

export interface WidgetStyle {
  color: ColorKey;
  /** 위젯 디자인 컬렉션 (없으면 캔버스 기본) */
  design?: CollectionId | 'auto';
  /** 표면 재질 (없으면 컬렉션 기본) */
  material?: MaterialId;
  /** 금액 위젯의 표시 단위 */
  currencyUnit: CurrencyUnit;
  /** 디자인 고정: 전체 테마를 바꿔도 이 위젯의 디자인은 유지 */
  locked?: boolean;
  /** 재질 고급 설정 */
  mat?: MaterialTune;
  /** 그래프·글자 고급 설정 */
  tune?: GraphicTune;
}

// ── 데이터 소스와 위젯 연결 ────────────────────────────────
export type ColumnType = 'number' | 'currency' | 'percent' | 'date' | 'text';
export interface DataColumn {
  key: string;
  name: string;
  type: ColumnType;
}
/** 숫자 열의 문자열 값 = 해석하지 못한 값(오류로 안내). 날짜는 YYYY-MM-DD 문자열 */
export type Cell = string | number | null;
export interface DataSource {
  id: string;
  name: string;
  columns: DataColumn[];
  rows: Cell[][];
  updatedAt: number;
  /** 가져온 파일 이름 등 */
  origin?: string;
}
export type Aggregate = 'none' | 'sum' | 'avg' | 'count' | 'max' | 'min';
export interface DataFilter {
  col: string;
  op: 'eq' | 'neq' | 'gt' | 'lt' | 'contains';
  value: string;
}
/** 위젯 ↔ 데이터 소스 연결. 디자인·배치와 독립적이다 */
export interface DataBinding {
  sourceId: string;
  /** 항목(가로축) 열 */
  x?: string | null;
  /** 값 열(여러 개면 계열) */
  y: string[];
  agg: Aggregate;
  filter?: DataFilter | null;
  /** 소수점 자릿수(표시 단위 기준). null이면 위젯 기본 */
  decimals?: number | null;
  /** 진행률·게이지의 목표값 */
  target?: number | null;
  /** 항목이 많을 때 마지막 N개만 */
  limit?: number | null;
}

export interface WidgetInstance<T extends WidgetType = WidgetType> {
  id: string;
  type: T;
  variant: string;
  title: string;
  importance: Importance;
  data: WidgetDataMap[T];
  style: WidgetStyle;
  placement?: WidgetPlacement;
  /** 데이터 소스 연결. 있으면 data는 연결된 값으로 계산된다 (data는 연결이 끊겼을 때의 마지막 값) */
  binding?: DataBinding | null;
}

// ── 배치 ────────────────────────────────────────────────────
export interface LayoutItem {
  widgetId: string;
  x: number; // column 0..cols-1
  y: number; // row 0..rows-1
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
  /** 배치에 쓴 그리드. rows > baseRows이면 캔버스를 아래로 늘렸다는 뜻 */
  grid: { cols: number; rows: number; baseRows: number };
  /** 무시된(그리드가 달라졌거나 충돌한) 고정 위치 */
  ignoredPins: string[];
}

/** Capture Mode 출력 비율 */
export type CaptureRatioId = 'canvas' | '16:9' | '4:3' | '1:1' | '4:5' | 'a4-landscape' | 'a4-portrait' | 'custom';

export interface CaptureSettings {
  ratio: CaptureRatioId;
  custom: { width: number; height: number };
  /** 출력 해상도: 기본(비율 기준 크기) · 4K(긴 변 3840) · 인쇄(긴 변 3508 = A4 300DPI) · 사용자(긴 변 px) */
  resolution?: 'base' | '4k' | 'print' | 'custom';
  customLong?: number;
  format?: 'png' | 'jpeg' | 'pdf' | 'pptx';
  /** PowerPoint: image = 쪽마다 고해상도 이미지 1장 · editable = 텍스트·표·차트를 편집 가능한 요소로(지원하지 않는 위젯은 이미지) */
  pptxMode?: 'image' | 'editable';
  /** 출력 전용 스타일. 원본 프로젝트 디자인은 바꾸지 않는다 */
  outputStyle?: 'original' | 'presentation';
  /** 출력 스타일의 브랜드 강조색 */
  brandColor?: ColorKey;
  /** 한 화면에 들어가지 않을 때 여러 쪽으로 나누기 (사용자가 승인한 경우에만) */
  split?: boolean;
}

// ── 프로젝트 ────────────────────────────────────────────────
/** 대시보드 전체 스타일. 테마 기본값 위에 덮어쓴다 */
export interface DashboardStyle {
  /** 배경 프리셋 id 또는 #RRGGBB */
  background: string;
  /** 위젯 모서리 곡률(px) */
  radius: number;
  /** 위젯 간격(px) */
  gap: number;
  /** 큰 숫자의 굵기 */
  numberStyle: 'light' | 'regular' | 'semibold' | 'bold';
  /** 디자인을 따로 정하지 않은 위젯이 쓰는 기본 컬렉션 */
  collection?: CollectionId;
  /** 편집 캔버스 크기. 위젯이 들어갈 공간의 한계이며, 사용자가 직접 바꿀 때만 바뀐다 */
  canvas?: EditCanvasId;
  /** 대시보드 전체 기본 재질 (위젯이 따로 고르지 않았을 때) */
  material?: MaterialId;
  /** 전체 재질 고급 설정 */
  mat?: MaterialTune;
  /** 정보 밀도 */
  density?: DensityId;
}

export type EditCanvasId = 'hd' | 'qhd' | '4:3' | '1:1' | 'a4-landscape' | 'a4-portrait';

export interface DashboardMeta {
  title: string;
  period: string;
  subtitle: string;
  /** 샘플(Demo) 데이터 표시 */
  showDemoBadge: boolean;
  themeId: 'pearl-report';
  style?: DashboardStyle;
  /** 보고서 정보 (모두 선택 사항, 비우면 표시하지 않음). 제목=title, 기간=period, 작성 부서=subtitle */
  report?: ReportInfo;
}

export interface ReportInfo {
  company?: string;
  /** 회사 로고 data URL (브라우저 안에서만 처리) */
  logo?: string;
  writtenAt?: string;
  asOf?: string;
  unitNote?: string;
  source?: string;
  note?: string;
  confidential?: '' | '대외비' | '사내 한정' | '기밀';
  pageNumbers?: boolean;
  hideBrand?: boolean;
}

export interface Project {
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  name: string;
  dashboard: DashboardMeta;
  layoutMode: LayoutMode;
  widgets: WidgetInstance[];
  layout: LayoutResult;
  capture: CaptureSettings;
  /** 마지막으로 적용한 레이아웃 틀 (표시용) */
  layoutPreset?: 'executive' | 'financial' | 'editorial' | 'bento' | null;
  /** 이 프로젝트의 데이터 소스. 여러 위젯이 공유한다 */
  dataSources?: DataSource[];
  updatedAt?: number;
}
