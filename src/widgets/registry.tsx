// Widget Registry — 새 위젯은 여기에 정의 하나를 추가하면 라이브러리·인스펙터·렌더러·배치 엔진에 모두 연결된다.
import type { ComponentType } from 'react';
import type { WidgetDataMap, WidgetInstance, WidgetStyle, WidgetType } from '@/shared-types';
import { LAYOUT_META, type LayoutMeta } from './meta';
import type { WidgetRenderProps } from './shared';
import { KpiWidget } from './kpi';
import { AreaWidget } from './area';
import { BarWidget } from './bar';
import { DonutWidget } from './donut';
import { GaugeWidget } from './gauge';
import { ProgressWidget } from './progress';

export type FieldKind = 'number' | 'nullableNumber' | 'text' | 'series' | 'select';

export interface DataField {
  key: string;
  label: string;
  kind: FieldKind;
  options?: { value: string; label: string }[];
  hint?: string;
}

export interface WidgetDefinition<T extends WidgetType = WidgetType> {
  type: T;
  label: string;
  category: '지표' | '차트' | '진행';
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
  description: '핵심 숫자와 전월 대비 증감',
  keywords: ['kpi', '지표', '숫자', '매출', 'metric'],
  variants: [
    { id: 'editorial', label: '에디토리얼' },
    { id: 'sparkline', label: '추이선' },
  ],
  layout: LAYOUT_META.kpi,
  usesCurrency: true,
  fields: [
    { key: 'kind', label: '값 형식', kind: 'select', options: KIND_OPTIONS },
    { key: 'value', label: '현재 값', kind: 'number', hint: '원 단위 원본 값' },
    { key: 'previous', label: '전월 값', kind: 'nullableNumber', hint: '비우면 증감 숨김' },
    {
      key: 'polarity',
      label: '증가의 의미',
      kind: 'select',
      options: [
        { value: 'up-good', label: '증가가 좋음' },
        { value: 'down-good', label: '감소가 좋음' },
      ],
    },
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
    { id: 'pill', label: '둥근 막대' },
    { id: 'segmented', label: '분절 막대' },
    { id: 'horizontal', label: '가로 막대' },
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
    { id: 'ring', label: '원형 + 범례' },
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
    { id: 'arc', label: '원호' },
    { id: 'blocks', label: '블록' },
  ],
  layout: LAYOUT_META.gauge,
  usesCurrency: false,
  fields: [
    { key: 'percent', label: '진행률 (%)', kind: 'number' },
    { key: 'caption', label: '설명', kind: 'text' },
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
    { id: 'track', label: '트랙' },
    { id: 'steps', label: '단계' },
    { id: 'ring', label: '원형 링' },
    { id: 'big', label: '큰 숫자' },
    { id: 'liquid', label: '액체' },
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

export const WIDGET_REGISTRY: { [T in WidgetType]: WidgetDefinition<T> } = { kpi, area, bar, donut, gauge, progress };

export const WIDGET_ORDER: WidgetType[] = ['kpi', 'area', 'bar', 'donut', 'gauge', 'progress'];

export function getDefinition<T extends WidgetType>(type: T): WidgetDefinition<T> {
  return WIDGET_REGISTRY[type];
}
