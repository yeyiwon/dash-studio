// 배치 엔진 측정: 기존 엔진(국소 삽입 · 자동 배치)과 개선 엔진을 같은 시나리오·같은 평가 기준으로 비교한다.
// BENCH=1 이면 결과를 scratch/bench.json 에 남긴다.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import type { LayoutResult, WidgetInstance } from '@/shared-types';
import { autoOrder, computeLayout, insertionIndex, placeNew, type LayoutArea } from '@/layout-engine';
import { evaluate } from '@/layout-engine/quality';
import { editArea } from '@/canvas';
import { BUSINESS, countScenario, template } from '../bench/scenarios';
import * as engine from '@/layout-engine/intelligent';

const area: LayoutArea = editArea(template('blank'));

function oldIncremental(ws: WidgetInstance[]): { widgets: WidgetInstance[]; layout: LayoutResult } {
  let widgets: WidgetInstance[] = [];
  let layout = computeLayout([], 'balanced', area);
  for (const w of ws) {
    const placed = placeNew({ widgets, layout, mode: 'balanced', area }, w);
    if (!placed) break;
    const at = insertionIndex(widgets, w);
    widgets = [...widgets.slice(0, at), w, ...widgets.slice(at)];
    layout = placed.layout;
  }
  return { widgets, layout };
}

function newIncremental(ws: WidgetInstance[]): { widgets: WidgetInstance[]; layout: LayoutResult } {
  let widgets: WidgetInstance[] = [];
  let layout = computeLayout([], 'balanced', area);
  for (const w of ws) {
    const placed = engine.placeWithIntent({ widgets, layout, mode: 'balanced', area }, w, { kind: 'auto' });
    if (!placed) break;
    widgets = placed.widgets;
    layout = placed.layout;
  }
  return { widgets, layout };
}

const q = (widgets: WidgetInstance[], layout: LayoutResult) =>
  evaluate({ items: layout.items, widgets, area, grid: layout.grid, overflow: layout.overflow });

const rows: Record<string, unknown>[] = [];
const rec = (scenario: string, method: string, widgets: WidgetInstance[], layout: LayoutResult) => {
  const r = q(widgets, layout);
  rows.push({ scenario, method, placed: layout.items.length, of: widgets.length, total: +r.total.toFixed(3), violations: r.violations.length, ...Object.fromEntries(Object.entries(r.scores).map(([k, v]) => [k, v === null ? null : +v.toFixed(3)])) });
  return r;
};

describe('layout bench', () => {
  for (const n of [1, 2, 3, 5, 8, 10]) {
    it(`${n} widgets`, () => {
      const ws = countScenario(n);
      const a = oldIncremental(ws);
      rec(`${n}개 · 차례로 추가`, 'old', a.widgets, a.layout);
      const b = newIncremental(ws);
      const rb = rec(`${n}개 · 차례로 추가`, 'new', b.widgets, b.layout);
      expect(rb.violations).toEqual([]);
      const o = autoOrder(ws);
      rec(`${n}개 · 자동 배치`, 'old', o, computeLayout(o, 'balanced', area));
      const s = engine.smartLayout(ws, 'balanced', area);
      const rs = rec(`${n}개 · 자동 배치`, 'new', s.widgets, s.layout);
      expect(rs.violations).toEqual([]);
    });
  }
  for (const t of BUSINESS) {
    it(t.label, () => {
      const p = template(t.id);
      const a = editArea(p);
      const o = autoOrder(p.widgets);
      const old = computeLayout(o, p.layoutMode, a);
      const ro = evaluate({ items: old.items, widgets: o, area: a, grid: old.grid, overflow: old.overflow });
      const s = engine.smartLayout(p.widgets, p.layoutMode, a);
      const rn = evaluate({ items: s.layout.items, widgets: s.widgets, area: a, grid: s.layout.grid, overflow: s.layout.overflow });
      for (const [m, r] of [['old', ro], ['new', rn]] as const) rows.push({ scenario: `${t.label} · 자동 배치`, method: m, total: +r.total.toFixed(3), violations: r.violations.length, ...Object.fromEntries(Object.entries(r.scores).map(([k, v]) => [k, v === null ? null : +v.toFixed(3)])) });
      expect(rn.violations).toEqual([]);
    });
  }
  it('report', () => {
    if (process.env.BENCH) fs.writeFileSync('scratch/bench.json', JSON.stringify(rows, null, 1));
    expect(rows.length).toBeGreaterThan(0);
  });
});
