import { describe, expect, test } from 'vitest';
import type { DataSource, LayoutResult, WidgetInstance } from '@/shared-types';
import { computeLayout } from '@/layout-engine';
import { evaluate } from '@/layout-engine/quality';
import { placeWithIntent, recommendLayouts, smartLayout } from '@/layout-engine/intelligent';
import { semanticOrder } from '@/layout-engine/semantics';
import { recommendVisuals } from '@/data-engine/recommend';
import { auditProject } from '@/design-system/audit';
import { editArea } from '@/canvas';
import { countScenario, mk, template } from '../bench/scenarios';

const area = editArea(template('blank'));
const ok = (ws: WidgetInstance[], l: LayoutResult) => evaluate({ items: l.items, widgets: ws, area, grid: l.grid, overflow: l.overflow }).violations;

function build(n: number) {
  const ws = countScenario(n);
  const r = smartLayout(ws, 'balanced', area);
  return { widgets: r.widgets, layout: r.layout, mode: 'balanced' as const, area };
}

describe('semantic engine', () => {
  test('semantic order puts summary metrics first and detail last', () => {
    const o = semanticOrder(countScenario(10)).map((w) => w.type);
    expect(o.indexOf('kpi')).toBeLessThan(o.indexOf('area'));
    expect(o.indexOf('area')).toBeLessThan(o.indexOf('table'));
  });
});

describe('smart layout', () => {
  test.each([1, 2, 3, 5, 8, 10])('%i widgets: no hard-constraint violations', (n) => {
    const r = build(n);
    expect(ok(r.widgets, r.layout)).toEqual([]);
    expect(r.layout.items).toHaveLength(n);
  });
  test('never worse than the previous engine on the same widgets', () => {
    for (const n of [3, 5, 8, 10]) {
      const ws = countScenario(n);
      const r = smartLayout(ws, 'balanced', area);
      const old = computeLayout(ws, 'balanced', area);
      const s = (w: WidgetInstance[], l: LayoutResult) => evaluate({ items: l.items, widgets: w, area, grid: l.grid }).total;
      expect(s(r.widgets, r.layout)).toBeGreaterThanOrEqual(s(ws, old) - 1e-9);
    }
  });
});

describe('smart placement', () => {
  const at = (l: LayoutResult, id: string) => l.items.find((i) => i.widgetId === id)!;
  test('top / bottom / left / right intents are honoured', () => {
    const c = build(5);
    const t = placeWithIntent(c, mk('kpi', { id: 'n1' }), { kind: 'top' })!;
    expect(at(t.layout, 'n1').y).toBe(0);
    const b = placeWithIntent(c, mk('table', { id: 'n2' }), { kind: 'bottom' })!;
    expect(at(b.layout, 'n2').y + at(b.layout, 'n2').h).toBe(b.layout.grid.rows);
    const l = placeWithIntent(c, mk('kpi', { id: 'n3' }), { kind: 'left' })!;
    expect(at(l.layout, 'n3').x).toBe(0);
    const r = placeWithIntent(c, mk('kpi', { id: 'n4' }), { kind: 'right' })!;
    expect(at(r.layout, 'n4').x + at(r.layout, 'n4').w).toBe(r.layout.grid.cols);
    for (const p of [t, b, l, r]) expect(p.quality.violations).toEqual([]);
  });
  test('near a widget: shares an edge with the target', () => {
    const c = build(5);
    const target = c.widgets[2].id;
    const p = placeWithIntent(c, mk('insight', { id: 'n5' }), { kind: 'near', target })!;
    const a = at(p.layout, 'n5');
    const b = at(p.layout, target);
    const touch = (a.x + a.w === b.x || b.x + b.w === a.x || a.y + a.h === b.y || b.y + b.h === a.y);
    expect(touch).toBe(true);
  });
  test('pinned widgets never move and the canvas never grows', () => {
    const c = build(5);
    const pinItem = c.layout.items[0];
    const widgets = c.widgets.map((w) => (w.id === pinItem.widgetId ? { ...w, placement: { size: 'auto' as const, pin: { ...pinItem, cols: c.layout.grid.cols, rows: c.layout.grid.baseRows } } } : w));
    for (const kind of ['auto', 'top', 'bottom', 'left'] as const) {
      const p = placeWithIntent({ ...c, widgets }, mk('kpi', { id: `p-${kind}` }), { kind });
      if (!p) continue;
      const it = at(p.layout, pinItem.widgetId);
      expect([it.x, it.y, it.w, it.h]).toEqual([pinItem.x, pinItem.y, pinItem.w, pinItem.h]);
      expect(p.layout.grid.rows).toBe(p.layout.grid.baseRows);
    }
  });
  test('refuses when there is no readable space', () => {
    let c = build(1);
    let added = 0;
    for (let i = 0; i < 40; i++) {
      const p = placeWithIntent(c, mk('table', { id: `f${i}` }));
      if (!p) break;
      c = { ...c, widgets: p.widgets, layout: p.layout };
      added++;
    }
    expect(added).toBeLessThan(40);
    expect(placeWithIntent(c, mk('table', { id: 'last' }))).toBeNull();
    expect(ok(c.widgets, c.layout)).toEqual([]);
  });
});

describe('layout recommendations', () => {
  test('8 widgets: six options, most of them actually different', () => {
    const ws = countScenario(8);
    const recs = recommendLayouts(ws, 'balanced', area);
    expect(recs.length).toBeGreaterThanOrEqual(5);
    for (const r of recs) expect(r.quality.violations).toEqual([]);
    expect(recs.filter((r) => !r.duplicateOf).length).toBeGreaterThanOrEqual(5);
    // 핵심 지표 강조형은 지표가 맨 위 줄에
    const m = recs.find((r) => r.id === 'metrics')!;
    const kpis = ws.filter((w) => w.type === 'kpi').map((w) => m.layout.items.find((i) => i.widgetId === w.id)!);
    expect(Math.max(...kpis.map((k) => k.y))).toBe(0);
  });
});

describe('visual intelligence', () => {
  const src = (columns: DataSource['columns'], rows: DataSource['rows']): DataSource => ({ id: 's', name: 's', columns, rows, updatedAt: 0 });
  test('time series → line first', () => {
    const s = src([{ key: 'm', name: '월', type: 'text' }, { key: 'v', name: '매출', type: 'currency' }], [['1월', 10], ['2월', 12], ['3월', 9], ['4월', 14]]);
    expect(recommendVisuals(s).recs[0].type).toBe('line');
  });
  test('categories → bar, few nonnegative categories also donut', () => {
    const s = src([{ key: 'c', name: '채널', type: 'text' }, { key: 'v', name: '매출', type: 'number' }], [['직접', 5], ['온라인', 3], ['파트너', 2]]);
    const types = recommendVisuals(s).recs.map((r) => r.type);
    expect(types[0]).toBe('bar');
    expect(types).toContain('donut');
  });
  test('actual vs target → variance', () => {
    const s = src([{ key: 'c', name: '부서', type: 'text' }, { key: 'a', name: '실적', type: 'number' }, { key: 't', name: '목표', type: 'number' }], [['A', 5, 6], ['B', 3, 2]]);
    expect(recommendVisuals(s).recs[0].type).toBe('variance');
  });
  test('no rows → no recommendation, no invented values', () => {
    const s = src([{ key: 'v', name: '값', type: 'number' }], []);
    const r = recommendVisuals(s);
    expect(r.recs).toEqual([]);
    expect(r.reason).toBeTruthy();
  });
});

describe('design assistant', () => {
  test('flags mixed currency units and many accent colours, with fixes', () => {
    const p = template('finance');
    const colors = ['ice', 'coral', 'lime', 'orange', 'pink', 'yellow', 'teal'] as const;
    const widgets = p.widgets.map((w, i) => ({ ...w, style: { ...w.style, color: colors[i % colors.length], currencyUnit: i === 0 ? 'million' : w.style.currencyUnit } })) as WidgetInstance[];
    const issues = auditProject({ ...p, widgets });
    const ids = issues.map((i) => i.id);
    expect(ids).toContain('colors');
    expect(ids).toContain('units');
    expect(issues.find((i) => i.id === 'units')!.fix?.kind).toBe('unit');
  });
  test('a clean corporate template raises no high-severity issue', () => {
    expect(auditProject(template('finance')).filter((i) => i.severity === 'high')).toEqual([]);
  });
});

describe('dimensional + 3D follow the composition rules', () => {
  test('3D object and dimensional variants are placed with intent, without breaking the layout', () => {
    const c = build(5);
    const obj = mk('object3d', { id: 'o3' });
    const p = placeWithIntent(c, obj, { kind: 'bottom' })!;
    expect(p.quality.violations).toEqual([]);
    const it = p.layout.items.find((i) => i.widgetId === 'o3')!;
    expect(it.y + it.h).toBe(p.layout.grid.rows);
    const r = smartLayout([...c.widgets, mk('gauge', { id: 'g9', variant: 'luminous' } as Partial<WidgetInstance>), obj], 'balanced', area);
    expect(ok(r.widgets, r.layout)).toEqual([]);
  });
});
