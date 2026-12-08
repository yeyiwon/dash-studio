// Widget Registry — 새 위젯은 여기에 정의 하나를 추가하면 라이브러리·인스펙터·렌더러·배치 엔진에 모두 연결된다.
import { Object3DWidget } from './object3d/Object3DWidget';
import type { ComponentType } from 'react';
import type { WidgetDataMap, WidgetInstance, WidgetStyle, WidgetType } from '@/shared-types';
import { LAYOUT_META, type LayoutMeta } from './meta';
import type { WidgetRenderProps } from './shared';
import { KpiWidget } from './kpi';
import { BIZ_ICONS, BubbleWidget, FinTableWidget, KpiGroupWidget } from './enterprise';
import { AreaWidget } from './area';
import { BarWidget } from './bar';
import { DonutWidget } from './donut';
import { GaugeWidget } from './gauge';
import { ProgressWidget } from './progress';
import { InsightWidget, VarianceWidget } from './report';
import { ComboWidget, StatusWidget, TreemapWidget, WaterfallWidget } from './business';
import { HeatmapWidget, LineWidget, StackedWidget } from './matrix';
import { CalendarWidget, ChecklistWidget, ClockWidget, ImageWidget, TableWidget, TextWidget, TimelineWidget } from './content';

export type FieldKind = 'model' | 'finrows' | 'kpiitems' | 'waterfall' | 'status' | 'variance' | 'insights' | 'number' | 'nullableNumber' | 'text' | 'series' | 'select' | 'matrix' | 'texttable' | 'checklist' | 'longtext' | 'image' | 'boolean';

export type WidgetCategory = '지표' | '차트' | '진행' | '생산성' | '시간' | '콘텐츠';
export const WIDGET_CATEGORIES: WidgetCategory[] = ['지표', '차트', '진행', '생산성', '시간', '콘텐츠'];

export interface DataField {
  key: string;
  label: string;
  kind: FieldKind;
  options?: { value: string; label: string }[];
  hint?: string;
  /** 이 그래프 디자인에서만 보이는 항목 */
  only?: string[];
}

export interface WidgetDefinition<T extends WidgetType = WidgetType> {
  type: T;
  label: string;
  category: WidgetCategory;
  description: string;
  keywords: string[];
  variants: { id: string; label: string }[];
  layout: LayoutMeta;
  /** 금액 단위 선택을 보여줄지 (data.kind === 'currency'일 때) */
  usesCurrency: boolean;
  fields: DataField[];
  create(): { title: string; variant: string; data: WidgetDataMap[T]; style: WidgetStyle };
  Component: ComponentType<WidgetRenderProps<WidgetInstance<T>>>;
}

const KIND_OPTIONS = [
  { value: 'currency', label: '금액' },
  { value: 'percent', label: '퍼센트' },
  { value: 'count', label: '수량' },
];

const months = ['6월', '7월', '8월', '9월', '10월', '11월'];

const kpi: WidgetDefinition<'kpi'> = {
  type: 'kpi',
  label: 'KPI Metric',
  category: '지표',
  description: '핵심 숫자와 비교 기준 대비 증감',
  keywords: ['kpi', '지표', '숫자', '매출', 'metric'],
  variants: [
    { id: 'editorial', label: '에디토리얼' },
    { id: 'large', label: '큰 숫자' },
    { id: 'sparkline', label: '추이선' },
    { id: 'comparison', label: 'Comparison' },
    { id: 'target', label: 'Target Metric' },
    { id: 'stacked', label: 'Stacked Metric' },
    { id: 'delta', label: '증감 강조' },
    { id: 'icon', label: 'Icon Card' },
    { id: 'ring', label: 'Number + Ring' },
    { id: 'dotmatrix', label: 'Dot Matrix Display' },
  ],
  layout: LAYOUT_META.kpi,
  usesCurrency: true,
  fields: [
    { key: 'kind', label: '값 형식', kind: 'select', options: KIND_OPTIONS },
    { key: 'value', label: '현재 값', kind: 'number', hint: '원 단위 원본 값' },
    { key: 'previous', label: '비교 값', kind: 'nullableNumber', hint: '비우면 증감 숨김' },
    {
      key: 'basis',
      label: '비교 기준',
      kind: 'select',
      options: [
        { value: 'mom', label: '전월 대비' },
        { value: 'yoy', label: '전년 동기 대비' },
        { value: 'prev', label: '이전 기간 대비' },
        { value: 'target', label: '목표 대비' },
        { value: 'budget', label: '예산 대비' },
      ],
    },
    {
      key: 'polarity',
      label: '증가의 의미',
      kind: 'select',
      options: [
        { value: 'up-good', label: '증가가 좋음' },
        { value: 'down-good', label: '감소가 좋음' },
      ],
    },
    { key: 'icon', label: '아이콘', kind: 'select', options: Object.entries(BIZ_ICONS).map(([value, v]) => ({ value, label: v.label })), only: ['icon'] },
    { key: 'yoy', label: '전년 동기 값', kind: 'nullableNumber', hint: '있으면 전년 대비도 표시', only: ['icon'] },
    { key: 'target', label: '목표 값', kind: 'nullableNumber', hint: '원형 게이지 = 실적 ÷ 목표', only: ['ring'] },
    { key: 'series', label: '추이 (추이선 variant)', kind: 'series' },
  ],
  create: () => ({
    title: '새 지표',
    variant: 'editorial',
    data: {
      kind: 'currency',
      value: 500_000_000,
      previous: 450_000_000,
      polarity: 'up-good',
      series: months.map((label, i) => ({ label, value: [410, 430, 420, 445, 450, 500][i] * 1_000_000 })),
    },
    style: { color: 'ice', currencyUnit: 'hundredMillion' },
  }),
  Component: KpiWidget,
};

const area: WidgetDefinition<'area'> = {
  type: 'area',
  label: 'Area Chart',
  category: '차트',
  description: '기간별 추이를 영역 그래프로',
  keywords: ['area', '영역', '추이', '시계열', '라인'],
  variants: [
    { id: 'smooth', label: '부드러운 곡선' },
    { id: 'luminous', label: 'Luminous Spline' },
    { id: 'precision', label: 'Precision Line' },
    { id: 'dotline', label: 'Dot & Line' },
    { id: 'spark', label: 'Minimal Sparkline' },
    { id: 'linear', label: '직선 · 포인트' },
  ],
  layout: LAYOUT_META.area,
  usesCurrency: true,
  fields: [
    { key: 'kind', label: '값 형식', kind: 'select', options: KIND_OPTIONS },
    { key: 'series', label: '시계열', kind: 'series' },
  ],
  create: () => ({
    title: '새 추이 그래프',
    variant: 'smooth',
    data: { kind: 'currency', series: months.map((label, i) => ({ label, value: [32, 35, 33, 38, 41, 44][i] * 10_000_000 })) },
    style: { color: 'ice', currencyUnit: 'hundredMillion' },
  }),
  Component: AreaWidget,
};

const bar: WidgetDefinition<'bar'> = {
  type: 'bar',
  label: 'Bar Chart',
  category: '차트',
  description: '항목별 값 비교',
  keywords: ['bar', '막대', '비교', 'column'],
  variants: [
    { id: 'vertical', label: '세로 막대' },
    { id: 'pill', label: 'Capsule Track' },
    { id: 'highlight', label: 'Floating Highlight' },
    { id: 'segmented', label: 'Segmented' },
    { id: 'dotbar', label: 'Dot Bar' },
    { id: 'ranking', label: 'Ranking' },
    { id: 'horizontal', label: '가로 막대' },
    { id: 'lollipop', label: '롤리팝' },
    { id: 'minimal', label: '미니멀' },
    { id: 'optical', label: 'Optical Bars' },
  ],
  layout: LAYOUT_META.bar,
  usesCurrency: true,
  fields: [
    { key: 'kind', label: '값 형식', kind: 'select', options: KIND_OPTIONS },
    { key: 'series', label: '항목', kind: 'series' },
  ],
  create: () => ({
    title: '새 막대 그래프',
    variant: 'vertical',
    data: { kind: 'currency', series: months.map((label, i) => ({ label, value: [21, 24, 22, 27, 25, 29][i] * 10_000_000 })) },
    style: { color: 'amethyst', currencyUnit: 'hundredMillion' },
  }),
  Component: BarWidget,
};

const donut: WidgetDefinition<'donut'> = {
  type: 'donut',
  label: 'Donut Chart',
  category: '차트',
  description: '전체 대비 구성 비율',
  keywords: ['donut', '도넛', '비율', '구성', 'pie', '파이'],
  variants: [
    { id: 'ring', label: '클래식' },
    { id: 'radial', label: 'Radial Bars' },
    { id: 'segmented', label: '분절' },
    { id: 'multi', label: '다중 링' },
    { id: 'stackbar', label: '비율 막대' },
    { id: 'semi', label: '반원' },
  ],
  layout: LAYOUT_META.donut,
  usesCurrency: true,
  fields: [
    { key: 'kind', label: '값 형식', kind: 'select', options: KIND_OPTIONS },
    { key: 'segments', label: '구성 항목', kind: 'series' },
  ],
  create: () => ({
    title: '새 구성 비율',
    variant: 'ring',
    data: {
      kind: 'currency',
      segments: [
        { label: '항목 A', value: 50_000_000 },
        { label: '항목 B', value: 30_000_000 },
        { label: '항목 C', value: 20_000_000 },
      ],
    },
    style: { color: 'ice', currencyUnit: 'million' },
  }),
  Component: DonutWidget,
};

const gauge: WidgetDefinition<'gauge'> = {
  type: 'gauge',
  label: 'Segmented Gauge',
  category: '진행',
  description: '진행률을 분절형 게이지로',
  keywords: ['gauge', '게이지', '사용률', '진행률', '퍼센트'],
  variants: [
    { id: 'arc', label: 'Segmented Arc' },
    { id: 'precision', label: 'Precision Radial' },
    { id: 'blocks', label: '블록' },
    { id: 'semi', label: '반원 계기판' },
    { id: 'ratio', label: 'Ratio Gauge' },
    { id: 'luminous', label: 'Luminous Ring' },
    { id: 'instrument', label: 'Precision Instrument' },
  ],
  layout: LAYOUT_META.gauge,
  usesCurrency: false,
  fields: [
    { key: 'percent', label: '값 (%)', kind: 'number' },
    { key: 'caption', label: '설명', kind: 'text' },
    { key: 'warnAt', label: '주의 경계', kind: 'nullableNumber', only: ['ratio'] },
    { key: 'goodAt', label: '양호 경계', kind: 'nullableNumber', only: ['ratio'] },
    { key: 'max', label: '축 최대값', kind: 'nullableNumber', only: ['ratio'] },
    {
      key: 'direction',
      label: '좋은 방향',
      kind: 'select',
      options: [
        { value: 'up', label: '높을수록 좋음 (유동비율 등)' },
        { value: 'down', label: '낮을수록 좋음 (부채비율 등)' },
      ],
      only: ['ratio'],
    },
  ],
  create: () => ({ title: '새 게이지', variant: 'arc', data: { percent: 64, caption: '목표 대비' }, style: { color: 'amethyst', currencyUnit: 'won' } }),
  Component: GaugeWidget,
};

const progress: WidgetDefinition<'progress'> = {
  type: 'progress',
  label: 'Progress Track',
  category: '진행',
  description: '현재값과 목표값의 진척',
  keywords: ['progress', '진행', '목표', '트랙', '마감'],
  variants: [
    { id: 'track', label: 'Capsule Track' },
    { id: 'segradial', label: 'Segmented Radial' },
    { id: 'orbit', label: 'Orbital Rings' },
    { id: 'big', label: 'Editorial Type' },
    { id: 'liquid', label: 'Liquid Fill' },
    { id: 'dots', label: 'Dot Matrix' },
    { id: 'waffle', label: 'Waffle' },
    { id: 'semi', label: 'Radial Gauge' },
    { id: 'steps', label: 'Modular Blocks' },
    { id: 'minimal', label: 'Minimal Line' },
    { id: 'ring', label: 'Ring' },
    { id: 'energy', label: 'Energy Track' },
    { id: 'reservoir', label: 'Liquid Reservoir' },
    { id: 'particles', label: 'Particle Vessel' },
  ],
  layout: LAYOUT_META.progress,
  usesCurrency: false,
  fields: [
    { key: 'current', label: '현재값', kind: 'number' },
    { key: 'target', label: '목표값', kind: 'number' },
    { key: 'unitLabel', label: '단위', kind: 'text' },
  ],
  create: () => ({ title: '새 진행 트랙', variant: 'track', data: { current: 6, target: 10, unitLabel: '건' }, style: { color: 'teal', currencyUnit: 'won' } }),
  Component: ProgressWidget,
};

const S = (color: WidgetStyle['color']): WidgetStyle => ({ color, currencyUnit: 'won' });
const KIND_FIELD: DataField = { key: 'kind', label: '값 형식', kind: 'select', options: KIND_OPTIONS };

const lineDef: WidgetDefinition<'line'> = {
  type: 'line',
  label: 'Line Chart',
  category: '차트',
  description: '여러 계열의 추이를 선으로 비교',
  keywords: ['line', '선', '추이', '비교', '트렌드'],
  variants: [
    { id: 'smooth', label: '곡선' },
    { id: 'dual', label: 'Dual Comparison' },
    { id: 'layered', label: 'Layered Area' },
    { id: 'linear', label: '각진 선' },
    { id: 'area', label: '영역' },
    { id: 'dot', label: '점' },
    { id: 'step', label: '계단' },
    { id: 'dashed', label: '비교 점선' },
    { id: 'gradient', label: 'Gradient Stroke' },
    ],
  layout: LAYOUT_META.line,
  usesCurrency: false,
  fields: [KIND_FIELD, { key: 'matrix', label: '계열 (행) × 기간 (열)', kind: 'matrix' }],
  create: () => ({
    title: '방문자 추이',
    variant: 'smooth',
    data: {
      kind: 'count',
      countSuffix: '명',
      columns: ['월', '화', '수', '목', '금', '토', '일'],
      rows: [
        { label: '이번 주', values: [820, 932, 901, 1134, 1290, 1530, 1420] },
        { label: '지난 주', values: [760, 810, 880, 940, 1010, 1180, 1100] },
      ],
    },
    style: S('ice'),
  }),
  Component: LineWidget,
};

const stackedDef: WidgetDefinition<'stacked'> = {
  type: 'stacked',
  label: 'Stacked Bar',
  category: '차트',
  description: '항목별 구성을 쌓거나 나란히 비교',
  keywords: ['stacked', '누적', '비교', '막대', 'grouped'],
  variants: [
    { id: 'stacked', label: '누적' },
    { id: 'grouped', label: '비교형' },
  ],
  layout: LAYOUT_META.stacked,
  usesCurrency: false,
  fields: [KIND_FIELD, { key: 'matrix', label: '계열 (행) × 항목 (열)', kind: 'matrix' }],
  create: () => ({
    title: '채널별 리드',
    variant: 'stacked',
    data: {
      kind: 'count',
      countSuffix: '건',
      columns: ['1분기', '2분기', '3분기', '4분기'],
      rows: [
        { label: '검색', values: [120, 160, 180, 210] },
        { label: '소셜', values: [80, 95, 140, 150] },
        { label: '추천', values: [40, 55, 60, 90] },
      ],
    },
    style: S('amethyst'),
  }),
  Component: StackedWidget,
};

const heatmapDef: WidgetDefinition<'heatmap'> = {
  type: 'heatmap',
  label: 'Heatmap',
  category: '차트',
  description: '요일·시간대처럼 두 기준의 강도',
  keywords: ['heatmap', '히트맵', '밀도', '패턴', '잔디'],
  variants: [
    { id: 'cells', label: '칸' },
    { id: 'dots', label: '점' },
  ],
  layout: LAYOUT_META.heatmap,
  usesCurrency: false,
  fields: [KIND_FIELD, { key: 'matrix', label: '행 × 열 값', kind: 'matrix' }],
  create: () => ({
    title: '요일·시간대 집중도',
    variant: 'cells',
    data: {
      kind: 'count',
      countSuffix: '회',
      columns: ['9시', '11시', '13시', '15시', '17시', '19시'],
      rows: [
        { label: '월', values: [4, 9, 3, 7, 6, 2] },
        { label: '화', values: [6, 8, 5, 9, 4, 1] },
        { label: '수', values: [3, 7, 6, 10, 8, 3] },
        { label: '목', values: [5, 10, 4, 8, 7, 2] },
        { label: '금', values: [7, 6, 2, 5, 9, 5] },
      ],
    },
    style: S('teal'),
  }),
  Component: HeatmapWidget,
};

const varianceDef: WidgetDefinition<'variance'> = {
  type: 'variance',
  label: 'Actual vs Plan',
  category: '지표',
  description: '실적과 목표·예산·전기 비교, 차이·달성률·상태',
  keywords: ['variance', '실적', '목표', '예산', '달성률', '차이', 'budget', 'target', '비교', '요약표', '재무'],
  variants: [
    { id: 'bullet', label: '목표 막대' },
    { id: 'table', label: '요약표' },
    { id: 'diverging', label: '차이율 막대' },
  ],
  layout: LAYOUT_META.variance,
  usesCurrency: true,
  fields: [
    { key: 'kind', label: '값 형식', kind: 'select', options: KIND_OPTIONS },
    { key: 'planLabel', label: '비교 대상 이름', kind: 'text', hint: '목표 · 예산 · 전월 · 전년' },
    {
      key: 'polarity',
      label: '좋은 방향',
      kind: 'select',
      options: [
        { value: 'up-good', label: '실적이 높을수록 좋음 (매출·목표)' },
        { value: 'down-good', label: '실적이 낮을수록 좋음 (비용·예산)' },
      ],
    },
    { key: 'items', label: '항목 · 실적 · 비교 값', kind: 'variance' },
  ],
  create: () => ({
    title: '부문별 목표 대비 실적',
    variant: 'bullet',
    data: {
      kind: 'currency',
      planLabel: '목표',
      polarity: 'up-good',
      items: [
        { label: '국내 영업', actual: 1_280_000_000, plan: 1_200_000_000 },
        { label: '해외 영업', actual: 860_000_000, plan: 900_000_000 },
        { label: '온라인', actual: 540_000_000, plan: 650_000_000 },
        { label: '파트너', actual: 310_000_000, plan: 300_000_000 },
      ],
    },
    style: { color: 'ice', currencyUnit: 'hundredMillion' },
  }),
  Component: VarianceWidget,
};

const insightDef: WidgetDefinition<'insight'> = {
  type: 'insight',
  label: 'Key Insights',
  category: '콘텐츠',
  description: '핵심 인사이트와 리스크를 상태와 함께',
  keywords: ['insight', '인사이트', '리스크', 'risk', 'alert', '경고', '요약', '코멘트'],
  variants: [
    { id: 'list', label: '목록' },
    { id: 'cards', label: '카드' },
  ],
  layout: LAYOUT_META.insight,
  usesCurrency: false,
  fields: [{ key: 'items', label: '내용 (직접 작성)', kind: 'insights' }],
  create: () => ({
    title: '핵심 인사이트',
    variant: 'list',
    data: {
      items: [
        { level: 'good', text: '국내 영업이 목표를 6.7% 초과 달성했습니다.' },
        { level: 'warn', text: '해외 영업은 목표 대비 4.4% 부족합니다.' },
        { level: 'risk', text: '온라인 채널이 2개월 연속 목표에 미달했습니다.' },
      ],
    },
    style: S('graphite'),
  }),
  Component: InsightWidget,
};

const waterfallDef: WidgetDefinition<'waterfall'> = {
  type: 'waterfall',
  label: 'Waterfall',
  category: '차트',
  description: '출발값에서 증감 요인을 거쳐 결과까지 (손익 다리)',
  keywords: ['waterfall', '워터폴', '폭포', '손익', '증감 요인', 'bridge', '브리지'],
  variants: [
    { id: 'classic', label: 'Classic Bridge' },
    { id: 'slim', label: 'Slim Capsule' },
  ],
  layout: LAYOUT_META.waterfall,
  usesCurrency: true,
  fields: [
    { key: 'kind', label: '값 형식', kind: 'select', options: KIND_OPTIONS },
    {
      key: 'polarity',
      label: '증가의 의미',
      kind: 'select',
      options: [
        { value: 'up-good', label: '증가가 좋음 (매출·이익)' },
        { value: 'down-good', label: '감소가 좋음 (비용)' },
      ],
    },
    { key: 'items', label: '항목 · 증감 (합계는 자동 계산)', kind: 'waterfall' },
  ],
  create: () => ({
    title: '매출에서 순이익까지',
    variant: 'classic',
    data: {
      kind: 'currency',
      polarity: 'up-good',
      items: [
        { label: '총매출', value: 1_280_000_000 },
        { label: '반품', value: -96_000_000 },
        { label: '매출원가', value: -540_000_000 },
        { label: '매출총이익', value: 0, total: true },
        { label: '판관비', value: -380_000_000 },
        { label: '기타수익', value: 42_000_000 },
        { label: '영업이익', value: 0, total: true },
      ],
    },
    style: { color: 'ice', currencyUnit: 'hundredMillion' },
  }),
  Component: WaterfallWidget,
};

const treemapDef: WidgetDefinition<'treemap'> = {
  type: 'treemap',
  label: 'Treemap',
  category: '차트',
  description: '항목별 비중을 면적으로',
  keywords: ['treemap', '트리맵', '비중', '구성', '점유율', 'share'],
  variants: [
    { id: 'blocks', label: 'Rounded Blocks' },
    { id: 'mosaic', label: 'Mosaic' },
    { id: 'mono', label: 'Monotone' },
  ],
  layout: LAYOUT_META.treemap,
  usesCurrency: true,
  fields: [
    { key: 'kind', label: '값 형식', kind: 'select', options: KIND_OPTIONS },
    { key: 'series', label: '항목', kind: 'series' },
  ],
  create: () => ({
    title: '채널별 매출 비중',
    variant: 'blocks',
    data: {
      kind: 'currency',
      series: [
        { label: '자사몰', value: 420_000_000 },
        { label: '오픈마켓', value: 310_000_000 },
        { label: '오프라인', value: 260_000_000 },
        { label: '제휴', value: 120_000_000 },
        { label: 'B2B', value: 90_000_000 },
        { label: '기타', value: 40_000_000 },
      ],
    },
    style: { color: 'ice', currencyUnit: 'hundredMillion' },
  }),
  Component: TreemapWidget,
};

const comboDef: WidgetDefinition<'combo'> = {
  type: 'combo',
  label: 'Combo Chart',
  category: '차트',
  description: '막대(왼쪽 축)와 선(오른쪽 축)을 함께 — 매출과 이익률 등',
  keywords: ['combo', '콤보', '막대 선', '이중 축', 'dual axis', '이익률'],
  variants: [
    { id: 'smooth', label: 'Bar + Spline' },
    { id: 'linear', label: 'Bar + Line' },
  ],
  layout: LAYOUT_META.combo,
  usesCurrency: true,
  fields: [
    { key: 'kind', label: '막대 값 형식', kind: 'select', options: KIND_OPTIONS },
    { key: 'lineKind', label: '선 값 형식', kind: 'select', options: KIND_OPTIONS },
    { key: 'matrix', label: '1행 막대 · 2행 선', kind: 'matrix' },
  ],
  create: () => ({
    title: '매출과 영업이익률',
    variant: 'smooth',
    data: {
      kind: 'currency',
      lineKind: 'percent',
      columns: ['6월', '7월', '8월', '9월', '10월', '11월'],
      rows: [
        { label: '매출', values: [1_190_000_000, 1_150_000_000, 1_210_000_000, 1_260_000_000, 1_200_000_000, 1_280_000_000] },
        { label: '영업이익률', values: [18.2, 16.9, 19.4, 21.0, 19.8, 22.4] },
      ],
    },
    style: { color: 'ice', currencyUnit: 'hundredMillion' },
  }),
  Component: ComboWidget,
};

const statusDef: WidgetDefinition<'status'> = {
  type: 'status',
  label: 'Status Summary',
  category: '지표',
  description: '여러 항목의 정상·주의·위험 상태를 한눈에',
  keywords: ['status', '상태', '현황', 'alert', '알림', '경고', '모니터링', 'health'],
  variants: [
    { id: 'grid', label: 'Status Tiles' },
    { id: 'list', label: 'Alert List' },
  ],
  layout: LAYOUT_META.status,
  usesCurrency: false,
  fields: [{ key: 'items', label: '항목 (직접 입력)', kind: 'status' }],
  create: () => ({
    title: '운영 현황',
    variant: 'grid',
    data: {
      items: [
        { label: '현금 잔고', status: 'ok', value: '42.6억', note: '3개월 운영 가능' },
        { label: '매출채권', status: 'warn', value: '18.4억', note: '90일 초과 2.1억' },
        { label: '재고 회전', status: 'ok', value: '6.2회', note: '목표 6회' },
        { label: '예산 집행', status: 'risk', value: '104%', note: '마케팅 초과' },
      ],
    },
    style: S('graphite'),
  }),
  Component: StatusWidget,
};

const tableDef: WidgetDefinition<'table'> = {
  type: 'table',
  label: 'Table',
  category: '차트',
  description: '행과 열로 정리한 상세 값',
  keywords: ['table', '표', '목록', '순위', '데이터'],
  variants: [
    { id: 'lines', label: '구분선' },
    { id: 'striped', label: '줄무늬' },
  ],
  layout: LAYOUT_META.table,
  usesCurrency: false,
  fields: [{ key: 'table', label: '표 (첫 줄 = 머리글)', kind: 'texttable' }],
  create: () => ({
    title: '상위 상품',
    variant: 'lines',
    data: {
      columns: ['상품', '판매', '증감'],
      rows: [
        ['베이직 티셔츠', '1,240', '+12%'],
        ['데님 재킷', '860', '+4%'],
        ['캔버스 토트', '720', '-3%'],
        ['울 니트', '540', '+18%'],
      ],
    },
    style: S('graphite'),
  }),
  Component: TableWidget,
};

const checklistDef: WidgetDefinition<'checklist'> = {
  type: 'checklist',
  label: 'Checklist',
  category: '생산성',
  description: '할 일과 완료 여부',
  keywords: ['checklist', '체크리스트', '할 일', 'todo', '투두'],
  variants: [
    { id: 'list', label: '목록' },
    { id: 'cards', label: '카드' },
  ],
  layout: LAYOUT_META.checklist,
  usesCurrency: false,
  fields: [{ key: 'items', label: '항목', kind: 'checklist' }],
  create: () => ({
    title: '오늘 할 일',
    variant: 'list',
    data: {
      items: [
        { text: '주간 리포트 공유', done: true },
        { text: '디자인 리뷰 피드백 정리', done: true },
        { text: '신규 고객 미팅 준비', done: false },
        { text: '배포 체크리스트 확인', done: false },
      ],
    },
    style: S('teal'),
  }),
  Component: ChecklistWidget,
};

const textDef: WidgetDefinition<'text'> = {
  type: 'text',
  label: 'Text',
  category: '콘텐츠',
  description: '메모 · 헤드라인 · 인용',
  keywords: ['text', '텍스트', '메모', 'memo', '제목', '인용', 'quote'],
  variants: [
    { id: 'memo', label: '메모' },
    { id: 'headline', label: '헤드라인' },
    { id: 'quote', label: '인용' },
  ],
  layout: LAYOUT_META.text,
  usesCurrency: false,
  fields: [
    { key: 'text', label: '내용', kind: 'longtext' },
    { key: 'note', label: '보조 문구', kind: 'text', hint: '출처·서명 등' },
  ],
  create: () => ({
    title: '메모',
    variant: 'memo',
    data: { text: '이번 주 목표\n· 신규 위젯 3종 출시\n· 사용자 인터뷰 5명', note: '' },
    style: S('amethyst'),
  }),
  Component: TextWidget,
};

const clockDef: WidgetDefinition<'clock'> = {
  type: 'clock',
  label: 'Clock',
  category: '시간',
  description: '지금 시각 · 다른 도시 시각',
  keywords: ['clock', '시계', '시간', '세계', 'world'],
  variants: [
    { id: 'digital', label: '디지털' },
    { id: 'analog', label: '아날로그' },
  ],
  layout: LAYOUT_META.clock,
  usesCurrency: false,
  fields: [
    { key: 'label', label: '이름', kind: 'text', hint: '비우면 위젯 제목' },
    {
      key: 'timeZone',
      label: '시간대',
      kind: 'select',
      options: [
        { value: '', label: '내 시간대' },
        { value: 'Asia/Seoul', label: '서울' },
        { value: 'Asia/Tokyo', label: '도쿄' },
        { value: 'Asia/Singapore', label: '싱가포르' },
        { value: 'Europe/London', label: '런던' },
        { value: 'Europe/Paris', label: '파리' },
        { value: 'America/New_York', label: '뉴욕' },
        { value: 'America/Los_Angeles', label: '로스앤젤레스' },
      ],
    },
    { key: 'hour12', label: '오전/오후 표시', kind: 'boolean' },
  ],
  create: () => ({ title: '서울', variant: 'digital', data: { label: '', timeZone: 'Asia/Seoul', hour12: true }, style: S('ice') }),
  Component: ClockWidget,
};

const calendarDef: WidgetDefinition<'calendar'> = {
  type: 'calendar',
  label: 'Calendar',
  category: '시간',
  description: '월 달력과 일정',
  keywords: ['calendar', '캘린더', '달력', '일정', '스케줄'],
  variants: [
    { id: 'month', label: '컬러 블록' },
    { id: 'minimal', label: '미니멀' },
    { id: 'agenda', label: '일정 타임라인' },
  ],
  layout: LAYOUT_META.calendar,
  usesCurrency: false,
  fields: [
    { key: 'year', label: '연도', kind: 'number' },
    { key: 'month', label: '월', kind: 'number' },
    { key: 'events', label: '일정 (이름 · 날짜)', kind: 'series' },
  ],
  create: () => ({
    title: '12월 일정',
    variant: 'month',
    data: {
      year: 2026,
      month: 12,
      events: [
        { label: '분기 리뷰', value: 4 },
        { label: '워크숍', value: 11 },
        { label: '출시', value: 18 },
        { label: '연말 결산', value: 29 },
      ],
    },
    style: S('coral'),
  }),
  Component: CalendarWidget,
};

const timelineDef: WidgetDefinition<'timeline'> = {
  type: 'timeline',
  label: 'Timeline',
  category: '생산성',
  description: '프로젝트 단계와 진행 상태',
  keywords: ['timeline', '타임라인', '로드맵', '마일스톤', '단계'],
  variants: [
    { id: 'horizontal', label: '가로' },
    { id: 'vertical', label: '세로' },
  ],
  layout: LAYOUT_META.timeline,
  usesCurrency: false,
  fields: [{ key: 'table', label: '단계 · 일정 · 상태(완료/진행/예정)', kind: 'texttable' }],
  create: () => ({
    title: '출시 로드맵',
    variant: 'horizontal',
    data: {
      columns: ['단계', '일정', '상태'],
      rows: [
        ['기획', '11.04', '완료'],
        ['디자인', '11.18', '완료'],
        ['개발', '12.09', '진행'],
        ['QA', '12.16', '예정'],
        ['출시', '12.18', '예정'],
      ],
    },
    style: S('ice'),
  }),
  Component: TimelineWidget,
};

const imageDef: WidgetDefinition<'image'> = {
  type: 'image',
  label: 'Image',
  category: '콘텐츠',
  description: '사진 · 로고 · 무드 이미지',
  keywords: ['image', '이미지', '사진', '로고', 'photo'],
  variants: [
    { id: 'framed', label: '액자' },
    { id: 'bleed', label: '꽉 채움' },
  ],
  layout: LAYOUT_META.image,
  usesCurrency: false,
  fields: [
    { key: 'src', label: '이미지', kind: 'image', hint: 'PNG·JPG, 내 기기에서만 처리' },
    {
      key: 'fit',
      label: '맞춤',
      kind: 'select',
      options: [
        { value: 'cover', label: '채우기(잘림 허용)' },
        { value: 'contain', label: '전체 보이기' },
      ],
    },
    { key: 'caption', label: '설명', kind: 'text' },
  ],
  create: () => ({ title: '이미지', variant: 'framed', data: { src: '', fit: 'cover', caption: '' }, style: S('ice') }),
  Component: ImageWidget,
};

const POL_FIELD: DataField = {
  key: 'polarity',
  label: '증가의 의미',
  kind: 'select',
  options: [
    { value: 'up-good', label: '증가가 좋음 (매출)' },
    { value: 'down-good', label: '감소가 좋음 (비용)' },
  ],
};

const kpigroupDef: WidgetDefinition<'kpigroup'> = {
  type: 'kpigroup',
  label: 'KPI Summary',
  category: '지표',
  description: '아이콘·숫자·전월/전년 대비를 여러 개 한 위젯에',
  keywords: ['kpi', 'summary', '요약', '지표', '아이콘', '전년', '전월', '여러'],
  variants: [
    { id: 'tiles', label: 'Icon Tiles' },
    { id: 'list', label: 'KPI List' },
    { id: 'strip', label: 'KPI Strip' },
    { id: 'stack', label: 'Layered Stack' },
  ],
  layout: LAYOUT_META.kpigroup,
  usesCurrency: true,
  fields: [{ key: 'items', label: '지표', kind: 'kpiitems' }],
  create: () => ({
    title: '핵심 지표',
    variant: 'tiles',
    data: {
      items: [
        { label: '매출', icon: 'revenue', kind: 'currency', value: 1_280_000_000, previous: 1_200_000_000, yoy: 1_090_000_000, polarity: 'up-good' },
        { label: '영업이익', icon: 'profit', kind: 'currency', value: 287_000_000, previous: 239_000_000, yoy: 251_000_000, polarity: 'up-good' },
        { label: '영업비용', icon: 'cost', kind: 'currency', value: 924_000_000, previous: 961_000_000, yoy: 880_000_000, polarity: 'down-good' },
        { label: '영업이익률', icon: 'percent', kind: 'percent', value: 22.4, previous: 19.9, yoy: 23.0, polarity: 'up-good' },
      ],
    },
    style: { color: 'ice', currencyUnit: 'hundredMillion' },
  }),
  Component: KpiGroupWidget,
};

const fintableDef: WidgetDefinition<'fintable'> = {
  type: 'fintable',
  label: 'Report Table',
  category: '지표',
  description: '그룹 소계·합계, 계획 대비 차이·달성률·전년비가 있는 보고 표',
  keywords: ['table', '표', '소계', '합계', '손익', '계층', '예산', 'p&l', '보고'],
  variants: [
    { id: 'grouped', label: 'Grouped Subtotals' },
    { id: 'flat', label: 'Ledger' },
  ],
  layout: LAYOUT_META.fintable,
  usesCurrency: true,
  fields: [
    { key: 'kind', label: '값 형식', kind: 'select', options: KIND_OPTIONS },
    { key: 'planLabel', label: '계획 열 이름', kind: 'text', hint: '목표·예산·계획' },
    POL_FIELD,
    { key: 'total', label: '합계 줄', kind: 'boolean' },
    { key: 'totalLabel', label: '합계 줄 이름', kind: 'text', hint: '예: 영업이익' },
    { key: 'rows', label: '행 (그룹 = 소계)', kind: 'finrows' },
  ],
  create: () => ({
    title: '손익 요약',
    variant: 'grouped',
    data: {
      kind: 'currency',
      planLabel: '계획',
      polarity: 'up-good',
      total: true,
      rows: [
        { label: '매출', level: 0, actual: null, plan: null },
        { label: '제품 매출', level: 1, actual: 920_000_000, plan: 880_000_000, prior: 810_000_000 },
        { label: '서비스 매출', level: 1, actual: 360_000_000, plan: 370_000_000, prior: 320_000_000 },
        { label: '영업비용', level: 0, actual: null, plan: null },
        { label: '인건비', level: 1, actual: -412_000_000, plan: -400_000_000, prior: -390_000_000 },
        { label: '마케팅비', level: 1, actual: -186_000_000, plan: -200_000_000, prior: -150_000_000 },
        { label: '운영비', level: 1, actual: -326_000_000, plan: -310_000_000, prior: -305_000_000 },
      ],
    },
    style: { color: 'graphite', currencyUnit: 'hundredMillion' },
  }),
  Component: FinTableWidget,
};

const bubbleDef: WidgetDefinition<'bubble'> = {
  type: 'bubble',
  label: 'Variance Bubble',
  category: '차트',
  description: '예산 규모 × 편차율 × 실적(원 크기)으로 이상 항목 찾기',
  keywords: ['bubble', '버블', '편차', '예산', '차이', 'variance', '산점도'],
  variants: [
    { id: 'quadrant', label: 'Quadrant' },
    { id: 'plain', label: 'Plain' },
  ],
  layout: LAYOUT_META.bubble,
  usesCurrency: true,
  fields: [
    { key: 'kind', label: '값 형식', kind: 'select', options: KIND_OPTIONS },
    { key: 'planLabel', label: '계획 이름', kind: 'text' },
    POL_FIELD,
    { key: 'items', label: '항목', kind: 'variance' },
  ],
  create: () => ({
    title: '부서별 예산 편차',
    variant: 'quadrant',
    data: {
      kind: 'currency',
      planLabel: '예산',
      polarity: 'down-good',
      items: [
        { label: '영업', actual: 412_000_000, plan: 400_000_000 },
        { label: '마케팅', actual: 238_000_000, plan: 200_000_000 },
        { label: '개발', actual: 512_000_000, plan: 540_000_000 },
        { label: '운영', actual: 146_000_000, plan: 150_000_000 },
        { label: '인사', actual: 92_000_000, plan: 80_000_000 },
      ],
    },
    style: { color: 'ice', currencyUnit: 'million' },
  }),
  Component: BubbleWidget,
};

const object3dDef: WidgetDefinition<'object3d'> = {
  type: 'object3d',
  label: '3D Object',
  category: '진행',
  description: '유리 캡슐·용기·링 같은 실제 3D 오브젝트 (값에 따라 채움) 또는 장식용 오브젝트',
  keywords: ['3d', '입체', '오브젝트', '유리', '캡슐', 'glb', 'gltf', '모델'],
  variants: [{ id: 'object', label: '3D Object' }],
  layout: LAYOUT_META.object3d,
  usesCurrency: false,
  fields: [
    {
      key: 'mode',
      label: '용도',
      kind: 'select',
      options: [
        { value: 'data', label: '데이터 시각화 (값에 따라 채움)' },
        { value: 'decor', label: '장식 (데이터와 무관)' },
      ],
    },
    {
      key: 'shape',
      label: '오브젝트',
      kind: 'select',
      options: [
        { value: 'capsule', label: '유리 캡슐' },
        { value: 'vessel', label: '투명 용기' },
        { value: 'sphere', label: '구체' },
        { value: 'ring', label: '원형 링' },
        { value: 'segments', label: '분절형 링' },
        { value: 'blocks', label: '기하학 블록' },
        { value: 'glb', label: '가져온 GLB 모델 (장식)' },
      ],
    },
    { key: 'value', label: '현재값', kind: 'number' },
    { key: 'target', label: '목표값', kind: 'number' },
    { key: 'unitLabel', label: '단위', kind: 'text' },
    { key: 'caption', label: '설명', kind: 'text' },
    {
      key: 'material',
      label: '재질',
      kind: 'select',
      options: [
        { value: 'glass', label: '유리' },
        { value: 'pearl', label: '진주' },
        { value: 'metal', label: '금속' },
        { value: 'matte', label: '무광' },
      ],
    },
    { key: 'glb', label: 'GLB · GLTF 파일', kind: 'model', hint: '이 브라우저 안에서만 읽고 저장합니다 (최대 4MB)' },
  ],
  create: () => ({ title: '3D 오브젝트', variant: 'object', data: { shape: 'capsule', mode: 'data', value: 64, target: 100, unitLabel: '%', caption: '', material: 'glass', rotY: 18, tilt: 12, zoom: 1, light: 'studio' }, style: { color: 'ice', currencyUnit: 'won' } }),
  Component: Object3DWidget,
};

export const WIDGET_REGISTRY: { [T in WidgetType]: WidgetDefinition<T> } = {
  kpigroup: kpigroupDef,
  fintable: fintableDef,
  bubble: bubbleDef,
  kpi,
  area,
  bar,
  donut,
  gauge,
  progress,
  line: lineDef,
  stacked: stackedDef,
  heatmap: heatmapDef,
  table: tableDef,
  waterfall: waterfallDef,
  treemap: treemapDef,
  combo: comboDef,
  status: statusDef,
  variance: varianceDef,
  insight: insightDef,
  checklist: checklistDef,
  text: textDef,
  clock: clockDef,
  calendar: calendarDef,
  timeline: timelineDef,
  image: imageDef,
  object3d: object3dDef,
};

export const WIDGET_ORDER: WidgetType[] = ['kpi', 'kpigroup', 'fintable', 'variance', 'bubble', 'status', 'line', 'area', 'bar', 'combo', 'waterfall', 'stacked', 'donut', 'treemap', 'heatmap', 'table', 'gauge', 'progress', 'checklist', 'timeline', 'calendar', 'clock', 'text', 'insight', 'image', 'object3d'];

export function getDefinition<T extends WidgetType>(type: T): WidgetDefinition<T> {
  return WIDGET_REGISTRY[type];
}
