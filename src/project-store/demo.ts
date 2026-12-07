// Demo Data — 실제 회사 자료가 아니다. 위젯 간 같은 지표가 서로 일치하도록 한 곳에서 계산한다.
import { SCHEMA_VERSION, type Project, type WidgetInstance } from '@/shared-types';
import { autoOrder, computeLayout } from '@/layout-engine';
import { contentArea, DEFAULT_CAPTURE } from '@/canvas';
import { getTheme } from '@/theme-engine';

const EOK = 100_000_000; // 1억 원

/** 2026년 월별 매출 (억 원). 마지막 값 = 당월(11월) 매출 */
const REVENUE = [9.8, 10.2, 11.0, 10.6, 11.4, 11.9, 11.5, 12.1, 12.6, 12.0, 12.8];
const MONTHS = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월'];

/** 11월 비용 구성 (억 원). 합계 = 당월 비용 */
const COST_BREAKDOWN: [string, number][] = [
  ['인건비', 4.12],
  ['마케팅', 1.86],
  ['운영비', 1.54],
  ['IT·인프라', 0.98],
  ['기타', 0.74],
];

/** 최근 6개월 비용 (억 원). 10월 = 전월 비용, 11월 = 당월 비용 */
const COST_6M: [string, number][] = [
  ['6월', 9.05],
  ['7월', 9.32],
  ['8월', 9.48],
  ['9월', 9.7],
  ['10월', 9.61],
  ['11월', 9.24],
];

const MONTH_BUDGET = 10.5; // 11월 비용 예산 (억 원)
const CLOSE_DONE = 14;
const CLOSE_TOTAL = 18;

const won = (eok: number) => Math.round(eok * EOK);
const round1 = (n: number) => Math.round(n * 10) / 10;

export const DEMO_FACTS = (() => {
  const costTotal = round1(COST_BREAKDOWN.reduce((a, [, v]) => a + v, 0) * 100) / 100;
  return {
    revenueNow: REVENUE[REVENUE.length - 1],
    revenuePrev: REVENUE[REVENUE.length - 2],
    costNow: COST_6M[COST_6M.length - 1][1],
    costPrev: COST_6M[COST_6M.length - 2][1],
    costBreakdownTotal: costTotal,
    budget: MONTH_BUDGET,
    budgetUsePct: round1((COST_6M[COST_6M.length - 1][1] / MONTH_BUDGET) * 100),
    closeDone: CLOSE_DONE,
    closeTotal: CLOSE_TOTAL,
  };
})();

export function demoWidgets(): WidgetInstance[] {
  const f = DEMO_FACTS;
  return [
    {
      id: 'w-1',
      type: 'kpi',
      variant: 'editorial',
      title: '당월 매출',
      importance: 3,
      data: {
        kind: 'currency',
        value: won(f.revenueNow),
        previous: won(f.revenuePrev),
        polarity: 'up-good',
        series: MONTHS.slice(-6).map((label, i) => ({ label, value: won(REVENUE.slice(-6)[i]) })),
      },
      style: { color: 'ice', currencyUnit: 'hundredMillion' },
    },
    {
      id: 'w-2',
      type: 'kpi',
      variant: 'editorial',
      title: '당월 비용',
      importance: 3,
      data: {
        kind: 'currency',
        value: won(f.costNow),
        previous: won(f.costPrev),
        polarity: 'down-good',
        series: COST_6M.map(([label, v]) => ({ label, value: won(v) })),
      },
      style: { color: 'amethyst', currencyUnit: 'hundredMillion' },
    },
    {
      id: 'w-3',
      type: 'gauge',
      variant: 'arc',
      title: '예산 사용률',
      importance: 2,
      data: { percent: f.budgetUsePct, caption: `예산 ${f.budget}억 중 ${f.costNow}억 사용` },
      style: { color: 'amethyst', currencyUnit: 'won' },
    },
    {
      id: 'w-4',
      type: 'progress',
      variant: 'steps',
      title: '월마감 진행률',
      importance: 2,
      data: { current: CLOSE_DONE, target: CLOSE_TOTAL, unitLabel: '건' },
      style: { color: 'teal', currencyUnit: 'won' },
    },
    {
      id: 'w-5',
      type: 'area',
      variant: 'smooth',
      title: '월별 매출 추이',
      importance: 3,
      data: { kind: 'currency', series: MONTHS.map((label, i) => ({ label, value: won(REVENUE[i]) })) },
      style: { color: 'ice', currencyUnit: 'hundredMillion' },
    },
    {
      id: 'w-6',
      type: 'donut',
      variant: 'ring',
      title: '비용 구성 비율',
      importance: 2,
      data: { kind: 'currency', segments: COST_BREAKDOWN.map(([label, v]) => ({ label, value: won(v) })) },
      style: { color: 'ice', currencyUnit: 'hundredMillion' },
    },
    {
      id: 'w-7',
      type: 'bar',
      variant: 'vertical',
      title: '최근 6개월 비용',
      importance: 1,
      data: { kind: 'currency', series: COST_6M.map(([label, v]) => ({ label, value: won(v) })) },
      style: { color: 'amethyst', currencyUnit: 'hundredMillion' },
    },
  ];
}

export function demoProject(): Project {
  const widgets = autoOrder(demoWidgets());
  const theme = getTheme('pearl-report');
  return {
    schemaVersion: SCHEMA_VERSION,
    id: 'demo-finance-monthly',
    name: '11월 재무 월간 보고',
    dashboard: {
      title: '재무 월간 보고',
      period: '2026년 11월 · 2026.11.01 – 11.30',
      subtitle: '경영지원본부 재무팀',
      showDemoBadge: true,
      themeId: 'pearl-report',
    },
    layoutMode: 'balanced',
    widgets,
    layout: computeLayout(widgets, 'balanced', contentArea(theme, theme.canvas), { allowGrow: true }),
    capture: DEFAULT_CAPTURE,
  };
}
