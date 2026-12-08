import { describe, expect, it } from 'vitest';
import { buildSource, planImport, resolveData } from '@/data-engine';
import { bindingFor, suggestWidgets } from '@/data-engine/recommend';
import type { WidgetInstance } from '@/shared-types';
import { useProjectStore } from '@/project-store/store';
import { TEMPLATES } from '@/project-store/templates';
import { getDefinition } from '@/widgets/registry';

const src = (rows: unknown[][], name = '표') => buildSource(rows, planImport(rows), name);

describe('data → widget suggestions', () => {
  const monthly = src([['월', '매출', '목표'], ['1월', 120, 130], ['2월', 135, 130], ['3월', 128, 140], ['4월', 150, 140]], '월별 매출');
  const regions = src([['지역', '매출'], ['서울', 420], ['부산', 210], ['대구', 160], ['광주', 90]], '지역별 매출');

  it('time series + target → KPI, trend, target comparison', () => {
    const { items } = suggestWidgets(monthly);
    const types = items.map((i) => i.type);
    expect(types[0]).toBe('kpi');
    expect(types).toContain('line');
    expect(types.some((t) => t === 'variance' || t === 'progress')).toBe(true);
    expect(items.filter((i) => i.selected).length).toBeGreaterThanOrEqual(2);
    // KPI는 시간 순서이므로 마지막 값과 직전 값
    const kpi = items.find((i) => i.type === 'kpi')!;
    const w = { ...getDefinition('kpi').create(), id: 'k', type: 'kpi', binding: kpi.binding } as unknown as WidgetInstance;
    const d = resolveData(w, [monthly])!;
    expect(d.value).toBe(150);
    expect(d.previous).toBe(128);
    // 목표 대비: 실적·목표 두 열
    const v = items.find((i) => i.type === 'variance' || i.type === 'progress')!;
    expect(v.binding.y.length).toBe(2);
  });

  it('category comparison → bar first, KPI is the total, no target widgets', () => {
    const { items } = suggestWidgets(regions);
    const sel = items.filter((i) => i.selected).map((i) => i.type);
    expect(sel).toContain('kpi');
    expect(sel).toContain('bar');
    expect(items.some((i) => i.type === 'variance' || i.type === 'progress')).toBe(false);
    const kpi = items.find((i) => i.type === 'kpi')!;
    expect(kpi.binding.x).toBeNull();
    const w = { ...getDefinition('kpi').create(), id: 'k', type: 'kpi', binding: kpi.binding } as unknown as WidgetInstance;
    expect(resolveData(w, [regions])!.value).toBe(880);
    expect(items.find((i) => i.type === 'donut')).toBeTruthy();
  });

  it('no numeric column → no suggestions, with a reason (never invents values)', () => {
    const r = suggestWidgets(src([['이름', '부서'], ['김', '영업'], ['이', '재무']]));
    expect(r.items).toEqual([]);
    expect(r.reason).toBeTruthy();
  });

  it('currency unit follows the size of the values (no 0.0억 for small numbers)', () => {
    expect(suggestWidgets(monthly).items[0].currencyUnit).toBe('won');
    const big = src([['월', '매출'], ['1월', 1_200_000_000], ['2월', 1_350_000_000]]);
    expect(suggestWidgets(big).items[0].currencyUnit).toBe('hundredMillion');
  });

  it('changing the type rebinds to the same table', () => {
    const b = bindingFor(monthly, 'combo');
    expect(b.sourceId).toBe(monthly.id);
    expect(b.y.length).toBe(2);
  });

  it('adds all or nothing (never hides widgets to make room)', () => {
    const st = useProjectStore.getState();
    const p = TEMPLATES.find((t) => t.id === 'finance')!.make();
    st.loadProject({ ...p, dataSources: [monthly] });
    const before = useProjectStore.getState().project.widgets.length;
    const many = Array.from({ length: 30 }, () => ({ type: 'table' as const, title: 't', binding: bindingFor(monthly, 'table') }));
    const r = useProjectStore.getState().addFromData(many);
    expect(r.ok).toBe(false);
    expect(useProjectStore.getState().project.widgets.length).toBe(before);
    const ok = useProjectStore.getState().addFromData(suggestWidgets(monthly).items.filter((i) => i.selected).slice(0, 1));
    expect(ok.ok).toBe(true);
    const now = useProjectStore.getState().project;
    expect(now.widgets.length).toBe(before + 1);
    expect(now.layout.overflow).toEqual([]);
    expect(now.widgets.at(-1)?.binding?.sourceId ?? now.widgets.find((w) => w.binding?.sourceId === monthly.id)?.binding?.sourceId).toBe(monthly.id);
  });
});

describe('layout safety', () => {
  it('auto arrange / layout mode never drop widgets to make them fit', () => {
    const st = useProjectStore.getState();
    st.loadProject(TEMPLATES.find((t) => t.id === 'blank')!.make());
    const pool = ['table', 'kpi', 'area', 'insight', 'kpi', 'donut', 'bar', 'kpi', 'progress', 'line', 'gauge', 'kpigroup', 'checklist', 'stacked', 'kpi', 'combo', 'status', 'timeline'] as const;
    for (let i = 0; i < 40; i++) useProjectStore.getState().addWidget(pool[i % pool.length]);
    const full = useProjectStore.getState().project;
    expect(full.layout.overflow).toEqual([]);
    for (const act of [() => useProjectStore.getState().autoArrange(), () => useProjectStore.getState().setLayoutMode('hero'), () => useProjectStore.getState().setLayoutMode('compact'), () => useProjectStore.getState().relayout()]) {
      act();
      const p = useProjectStore.getState().project;
      expect(p.widgets.length).toBe(full.widgets.length);
      expect(p.layout.overflow).toEqual([]);
      expect(p.layout.items.length).toBe(full.widgets.length);
    }
  });
});

describe('suggestions with several columns', () => {
  const s = buildSource([['월', '지역', '매출', '주문수'], ['1월', '서울', 420, 11], ['1월', '부산', 250, 6], ['2월', '서울', 460, 12], ['2월', '부산', 270, 7]], planImport([['월', '지역', '매출', '주문수'], ['1월', '서울', 420, 11]]), '판매');
  it('a second category column gives a per-category bar; trend lines never mix units', () => {
    const { items } = suggestWidgets(s);
    const bar = items.find((i) => i.type === 'bar' && i.binding.x === s.columns.find((c) => c.name === '지역')!.key);
    expect(bar?.selected).toBe(true);
    const line = items.find((i) => i.type === 'line');
    const types = line!.binding.y.map((k) => s.columns.find((c) => c.key === k)!.type);
    expect(new Set(types).size).toBe(1);
  });
});
