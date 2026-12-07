import { describe, expect, test, beforeEach } from 'vitest';
import { demoWidgets, DEMO_FACTS } from '@/project-store/demo';
import { formatFull, formatTick, formatValue, percentChange } from '@/widgets/format';
import { parseNumber } from '@/editor/fields';
import { useProjectStore } from '@/project-store/store';
import type { WidgetInstance } from '@/shared-types';

const byTitle = (t: string) => demoWidgets().find((w) => w.title === t)!;

describe('demo data 일관성', () => {
  test('당월 매출 KPI = 월별 매출 추이의 마지막 값, 전월 = 직전 값', () => {
    const kpi = byTitle('당월 매출') as WidgetInstance<'kpi'>;
    const area = byTitle('월별 매출 추이') as WidgetInstance<'area'>;
    const s = area.data.series;
    expect(kpi.data.value).toBe(s[s.length - 1].value);
    expect(kpi.data.previous).toBe(s[s.length - 2].value);
    expect(kpi.data.series.at(-1)!.value).toBe(kpi.data.value);
  });

  test('당월 비용 KPI = 비용 구성 합계 = 최근 6개월 비용의 마지막 막대', () => {
    const kpi = byTitle('당월 비용') as WidgetInstance<'kpi'>;
    const donut = byTitle('비용 구성 비율') as WidgetInstance<'donut'>;
    const bar = byTitle('최근 6개월 비용') as WidgetInstance<'bar'>;
    const sum = donut.data.segments.reduce((a, s) => a + s.value, 0);
    expect(sum).toBe(kpi.data.value);
    expect(bar.data.series.at(-1)!.value).toBe(kpi.data.value);
    expect(bar.data.series.at(-2)!.value).toBe(kpi.data.previous);
  });

  test('예산 사용률 = 당월 비용 / 예산', () => {
    const g = byTitle('예산 사용률') as WidgetInstance<'gauge'>;
    expect(g.data.percent).toBeCloseTo((DEMO_FACTS.costNow / DEMO_FACTS.budget) * 100, 1);
  });
});

describe('format', () => {
  test('억원 표기와 원화 기호', () => {
    expect(formatValue(1_280_000_000, 'currency', 'hundredMillion')).toEqual({ prefix: '₩', number: '12.8', suffix: '억' });
    expect(formatFull(924_000_000, 'currency', 'hundredMillion')).toBe('₩9.2억');
    expect(formatFull(1_280_000_000, 'currency', 'won')).toBe('₩1,280,000,000');
    expect(formatFull(1_280_000_000, 'currency', 'million')).toBe('₩1,280백만');
    expect(formatFull(88, 'percent', 'won')).toBe('88.0%');
  });
  test('축 눈금은 정수면 소수점 생략', () => {
    expect(formatTick(1_500_000_000, 'currency', 'hundredMillion')).toBe('15억');
    expect(formatTick(250_000_000, 'currency', 'hundredMillion')).toBe('2.5억');
  });
  test('증감률', () => {
    expect(percentChange(128, 120)).toBeCloseTo(6.6667, 3);
    expect(percentChange(1, 0)).toBeNull();
    expect(percentChange(1, null)).toBeNull();
  });
  test('입력 파싱: 쉼표 허용, 잘못된 값 거부', () => {
    expect(parseNumber('1,234.5')).toBe(1234.5);
    expect(parseNumber('12억')).toBeNull();
    expect(parseNumber('')).toBeNull();
  });
});

describe('project store', () => {
  beforeEach(() => useProjectStore.getState().reset());

  test('추가 → 삭제 → 실행 취소 → 다시 실행', () => {
    const s = useProjectStore.getState();
    const n0 = s.project.widgets.length;
    const id = s.addWidget('gauge');
    expect(useProjectStore.getState().project.widgets).toHaveLength(n0 + 1);
    useProjectStore.getState().removeWidget(id);
    expect(useProjectStore.getState().project.widgets).toHaveLength(n0);
    useProjectStore.getState().undo();
    expect(useProjectStore.getState().project.widgets.some((w) => w.id === id)).toBe(true);
    useProjectStore.getState().undo();
    expect(useProjectStore.getState().project.widgets).toHaveLength(n0);
    useProjectStore.getState().redo();
    useProjectStore.getState().redo();
    expect(useProjectStore.getState().project.widgets).toHaveLength(n0);
  });

  test('variant 변경 시 데이터 보존', () => {
    const s = useProjectStore.getState();
    const w = s.project.widgets.find((x) => x.type === 'bar')!;
    const before = JSON.stringify(w.data);
    s.updateWidget(w.id, { variant: 'horizontal' });
    const after = useProjectStore.getState().project.widgets.find((x) => x.id === w.id)!;
    expect(after.variant).toBe('horizontal');
    expect(JSON.stringify(after.data)).toBe(before);
  });

  test('연속 입력은 실행 취소 한 번으로 묶인다', () => {
    const s = useProjectStore.getState();
    const id = s.project.widgets[0].id;
    s.updateWidget(id, { title: 'a' }, 'k');
    s.updateWidget(id, { title: 'ab' }, 'k');
    s.updateWidget(id, { title: 'abc' }, 'k');
    expect(useProjectStore.getState().past).toHaveLength(1);
    useProjectStore.getState().undo();
    expect(useProjectStore.getState().project.widgets[0].title).toBe('당월 매출');
  });

  test('프로젝트 스키마에 버전이 있다', () => {
    expect(useProjectStore.getState().project.schemaVersion).toBe(1);
  });
});
