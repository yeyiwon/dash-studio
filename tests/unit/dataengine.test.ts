import { describe, expect, it } from 'vitest';
import { boundWidget, buildSource, cellIssue, detectType, groupRows, parseCell, parseDelimited, planImport, retypeColumn, sourceIssues } from '@/data-engine';
import type { DataSource, WidgetInstance } from '@/shared-types';
import { demoProject } from '@/project-store/demo';

const CSV = `월,매출,비용,지역
2026-01,"1,200",800,서울
2026-02,1500,900,부산
2026-03,₩1800,abc,서울
2026-04,,1000,서울`;

describe('data engine', () => {
  it('parses CSV with quotes and detects types', () => {
    const raw = parseDelimited(CSV);
    expect(raw[1][1]).toBe('1,200');
    const plan = planImport(raw);
    expect(plan.names).toEqual(['월', '매출', '비용', '지역']);
    expect(plan.types).toEqual(['date', 'currency', 'currency', 'text']);
  });

  it('parses tab-separated paste', () => {
    const raw = parseDelimited('항목\t값\nA\t1\nB\t2');
    expect(raw).toEqual([['항목', '값'], ['A', '1'], ['B', '2']]);
  });

  it('parses Korean number and date formats', () => {
    expect(parseCell('₩1,234', 'currency')).toBe(1234);
    expect(parseCell('3억', 'currency')).toBe(3e8);
    expect(parseCell('12.5%', 'percent')).toBe(12.5);
    expect(parseCell('(1,200)', 'number')).toBe(-1200);
    expect(parseCell('2026년 3월 4일', 'date')).toBe('2026-03-04');
    expect(parseCell(new Date(2026, 2, 4), 'date')).toBe('2026-03-04');
    expect(parseCell('abc', 'number')).toBe('abc');
    expect(cellIssue('abc', 'number')).toBe('invalid');
    expect(cellIssue(null, 'number')).toBe('missing');
    expect(detectType(['10%', '20%'])).toBe('percent');
  });

  it('reports invalid and missing cells and retypes', () => {
    const raw = parseDelimited(CSV);
    const s = buildSource(raw, planImport(raw), '매출');
    const iss = sourceIssues(s);
    expect(iss.invalid).toBe(1);
    expect(iss.missing).toBe(1);
    const t = retypeColumn(s, 1, 'text');
    expect(t.rows[0][1]).toBe('1200');
  });

  it('groups, filters and aggregates', () => {
    const raw = parseDelimited(CSV);
    const s = buildSource(raw, planImport(raw), '매출');
    const g = groupRows(s, { sourceId: s.id, x: '지역', y: ['비용'], agg: 'sum' });
    expect(g.labels).toEqual(['서울', '부산']);
    expect(g.series[0]).toEqual([1800, 900]);
    expect(g.skipped).toBe(1);
    const f = groupRows(s, { sourceId: s.id, x: '월', y: ['매출'], agg: 'sum', filter: { col: '지역', op: 'eq', value: '서울' } });
    expect(f.labels).toEqual(['2026-01', '2026-03', '2026-04']);
    const avg = groupRows(s, { sourceId: s.id, x: null, y: ['비용'], agg: 'avg' });
    expect(avg.series[0][0]).toBe(900);
    const cnt = groupRows(s, { sourceId: s.id, x: '지역', y: ['매출'], agg: 'count' });
    expect(cnt.series[0]).toEqual([3, 1]);
  });

  it('one source drives several widgets; design and placement untouched', () => {
    const raw = parseDelimited('월,매출\n2026-01,100\n2026-02,140\n2026-03,180');
    const s: DataSource = buildSource(raw, planImport(raw), '매출');
    const p = demoProject();
    const kpi = p.widgets.find((w) => w.type === 'kpi')!;
    const bar = p.widgets.find((w) => w.type === 'bar' || w.type === 'area')!;
    const bind = (w: WidgetInstance) => ({ ...w, binding: { sourceId: s.id, x: '월', y: ['매출'], agg: 'sum' as const } });
    const k = boundWidget(bind(kpi), [s]);
    const b = boundWidget(bind(bar), [s]);
    expect((k.data as { value: number }).value).toBe(180);
    expect((k.data as { previous: number }).previous).toBe(140);
    expect((b.data as { series: { value: number }[] }).series.map((x) => x.value)).toEqual([100, 140, 180]);
    expect(k.variant).toBe(kpi.variant);
    expect(k.style).toEqual(kpi.style);
    expect(k.placement).toEqual(kpi.placement);
    // 데이터를 바꾸면 둘 다 바뀐다
    const s2 = { ...s, rows: [...s.rows, ['2026-04', 260]] };
    expect((boundWidget(bind(kpi), [s2]).data as { value: number }).value).toBe(260);
    expect((boundWidget(bind(bar), [s2]).data as { series: unknown[] }).series).toHaveLength(4);
  });

  it('keeps column keys when replacing data with same headers', () => {
    const a = parseDelimited('월,매출\n1월,1');
    const b = parseDelimited('월,매출\n1월,5\n2월,9');
    const s1 = buildSource(a, planImport(a), 'x', 'ds-1');
    const s2 = buildSource(b, planImport(b), 'x', 'ds-1');
    expect(s2.columns.map((c) => c.key)).toEqual(s1.columns.map((c) => c.key));
  });
});
