// Composition Engine 벤치마크 — 기존 엔진(Baseline)과 개선 엔진을 같은 입력·같은 평가 기준으로 비교한다.
// BENCH=1 이면 scratch/composition-bench.json 에 결과를 남긴다(보고서 표의 원자료).
//
// Baseline: computeLayout(autoOrder) 자동 배치 + placeNew 국소 삽입 (Phase 05 엔진, 위치 의도 없음)
// 개선    : smartLayout(후보 생성·평가·국소 탐색) + placeWithIntent(위치 의도)
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import type { EditCanvasId, LayoutItem, LayoutResult, Project, WidgetInstance, WidgetType } from '@/shared-types';
import { autoOrder, computeLayout, placeNew, removeLocal, swapLocal, type LayoutArea } from '@/layout-engine';
import { evaluate, intentScore, type Intent } from '@/layout-engine/quality';
import * as engine from '@/layout-engine/intelligent';
import { editArea } from '@/canvas';
import { mk, template } from '../bench/scenarios';

const CANVASES: EditCanvasId[] = ['hd', 'a4-landscape', 'a4-portrait', '1:1'];
const POOL: WidgetType[] = ['table', 'kpi', 'area', 'insight', 'kpi', 'donut', 'bar', 'kpi', 'progress', 'line', 'gauge', 'kpigroup', 'checklist', 'stacked', 'kpi', 'combo', 'status', 'timeline', 'heatmap', 'variance'];

function projectOn(canvas: EditCanvasId): Project {
  const p = template('blank');
  return { ...p, dashboard: { ...p.dashboard, style: { ...p.dashboard.style!, canvas } } };
}
const areaOn = (canvas: EditCanvasId): LayoutArea => editArea(projectOn(canvas));

function widgets(n: number): WidgetInstance[] {
  return POOL.slice(0, n).map((t, i) => mk(t, { id: `w${i + 1}`, title: `${t} ${i + 1}`, importance: i === 1 ? 3 : 2 } as Partial<WidgetInstance>));
}

const timeIt = <T,>(f: () => T): { v: T; ms: number } => {
  const runs: number[] = [];
  let v!: T;
  for (let i = 0; i < 3; i++) {
    const t = performance.now();
    v = f();
    runs.push(performance.now() - t);
  }
  return { v, ms: runs.sort((a, b) => a - b)[1] };
};

const util = (l: LayoutResult) => l.items.reduce((a, i) => a + i.w * i.h, 0) / (l.grid.cols * l.grid.baseRows);
const key = (l: LayoutResult) => [...l.items].sort((a, b) => a.widgetId.localeCompare(b.widgetId)).map((i) => `${i.widgetId}:${i.x},${i.y},${i.w},${i.h}`).join('|');
const moved = (a: LayoutItem[], b: LayoutItem[]) => a.filter((p) => { const q = b.find((i) => i.widgetId === p.widgetId); return q && (q.x !== p.x || q.y !== p.y || q.w !== p.w || q.h !== p.h); }).length;

const rows: Record<string, unknown>[] = [];
const rec = (group: string, scenario: string, method: 'old' | 'new', ws: WidgetInstance[], l: LayoutResult, area: LayoutArea, extra: Record<string, unknown> = {}) => {
  const q = evaluate({ items: l.items, widgets: ws, area, grid: l.grid, overflow: l.overflow });
  const r = { group, scenario, method, placed: l.items.length, of: ws.length, total: +q.total.toFixed(3), violations: q.violations.length, minSizeOk: !q.violations.some((v) => v.includes('최소')), util: +util(l).toFixed(3), ...extra };
  rows.push(r);
  return { q, r };
};

describe('composition bench', { timeout: 180_000 }, () => {
  for (const canvas of CANVASES) {
    it(`auto arrange 1–20 · ${canvas}`, () => {
      const area = areaOn(canvas);
      for (let n = 1; n <= 20; n++) {
        const ws = widgets(n);
        const o = timeIt(() => computeLayout(autoOrder(ws), 'balanced', area));
        rec('auto', `${canvas} · ${n}개`, 'old', autoOrder(ws), o.v, area, { n, canvas, ms: +o.ms.toFixed(2) });
        const s = timeIt(() => engine.smartLayout(ws, 'balanced', area));
        const { q } = rec('auto', `${canvas} · ${n}개`, 'new', s.v.widgets, s.v.layout, area, { n, canvas, ms: +s.ms.toFixed(2), candidate: s.v.candidate });
        // 들어갈 수 있는 위젯은 위반 없이 넣는다 (넣지 못하면 넘침으로 정직하게 보고)
        expect(q.violations.filter((v) => !v.startsWith('넣지 못한'))).toEqual([]);
        // 재현성: 같은 입력이면 같은 결과
        expect(key(engine.smartLayout(ws, 'balanced', area).layout)).toBe(key(s.v.layout));
      }
    });
  }

  it('local search on/off', () => {
    for (const canvas of CANVASES) {
      const area = areaOn(canvas);
      for (let n = 3; n <= 12; n++) {
        const ws = widgets(n);
        const off = timeIt(() => engine.smartLayout(ws, 'balanced', area, { searchBudget: 0 }));
        const on = timeIt(() => engine.smartLayout(ws, 'balanced', area));
        const q0 = evaluate({ items: off.v.layout.items, widgets: off.v.widgets, area, grid: off.v.layout.grid });
        const q1 = evaluate({ items: on.v.layout.items, widgets: on.v.widgets, area, grid: on.v.layout.grid });
        rows.push({ group: 'search', scenario: `${canvas} · ${n}개`, canvas, n, offTotal: +q0.total.toFixed(3), onTotal: +q1.total.toFixed(3), offMs: +off.ms.toFixed(1), onMs: +on.ms.toFixed(1), picked: on.v.candidate });
        expect(q1.total).toBeGreaterThanOrEqual(q0.total - 1e-9);
      }
    }
  });

  it('incremental add 1–20 (moves per add)', () => {
    const area = areaOn('hd');
    for (const m of ['old', 'new'] as const) {
      let ws: WidgetInstance[] = [];
      let layout = computeLayout([], 'balanced', area);
      let mv = 0;
      let ms = 0;
      let added = 0;
      for (const w of widgets(20)) {
        const t = performance.now();
        const res = m === 'old' ? placeNew({ widgets: ws, layout, mode: 'balanced', area }, w) : engine.placeWithIntent({ widgets: ws, layout, mode: 'balanced', area }, w);
        ms += performance.now() - t;
        if (!res) break;
        mv += moved(layout.items, res.layout.items);
        ws = m === 'old' ? [...ws, w] : (res as engine.Placement).widgets;
        layout = res.layout;
        added++;
      }
      const { q } = rec('add', '차례로 추가 (16:9)', m, ws, layout, area, { added, movesPerAdd: +(mv / Math.max(1, added)).toFixed(2), msPerAdd: +(ms / Math.max(1, added)).toFixed(2) });
      expect(q.violations).toEqual([]);
    }
  });

  it('placement intents', () => {
    const area = areaOn('hd');
    const base = widgets(6);
    const s = engine.smartLayout(base, 'balanced', area);
    const ctx = { widgets: s.widgets, layout: s.layout, mode: 'balanced' as const, area };
    const target = s.widgets[2].id;
    const intents: Intent[] = [{ kind: 'top' }, { kind: 'bottom' }, { kind: 'left' }, { kind: 'right' }, { kind: 'middle' }, { kind: 'before', target }, { kind: 'after', target }, { kind: 'near', target }];
    let ok = { old: 0, new: 0 };
    for (const intent of intents) {
      const inc = mk('kpi', { id: 'incoming', title: '새 KPI' } as Partial<WidgetInstance>);
      const o = placeNew(ctx, inc)!;
      const n = engine.placeWithIntent(ctx, inc, intent)!;
      for (const [m, l] of [['old', o.layout], ['new', n.layout]] as const) {
        const it = l.items.find((i) => i.widgetId === 'incoming')!;
        const sc = intentScore(it, intent, l.items, l.grid);
        const hit = sc >= 0.6;
        if (hit) ok[m]++;
        rec('intent', `의도 ${intent.kind}`, m, [...ctx.widgets, inc], l, area, { intent: intent.kind, intentScore: +sc.toFixed(2), satisfied: hit, moved: moved(ctx.layout.items, l.items) });
      }
    }
    rows.push({ group: 'intent', scenario: '의도 충족률', method: 'old', rate: ok.old / intents.length });
    rows.push({ group: 'intent', scenario: '의도 충족률', method: 'new', rate: ok.new / intents.length });
    expect(ok.new).toBeGreaterThanOrEqual(ok.old);
  });

  it('pinned widgets are never moved', () => {
    for (const canvas of ['hd', 'a4-portrait'] as const) {
      const area = areaOn(canvas);
      const s = engine.smartLayout(widgets(8), 'balanced', area);
      const pinIds = [s.widgets[0].id, s.widgets[4].id];
      const ws = s.widgets.map((w) => {
        if (!pinIds.includes(w.id)) return w;
        const it = s.layout.items.find((i) => i.widgetId === w.id)!;
        return { ...w, placement: { ...w.placement, pin: { x: it.x, y: it.y, w: it.w, h: it.h, cols: s.layout.grid.cols, rows: s.layout.grid.baseRows } } } as WidgetInstance;
      });
      const extra = [...ws, mk('bar', { id: 'p-extra' } as Partial<WidgetInstance>)];
      const o = computeLayout(autoOrder(extra), 'balanced', area);
      rec('pin', `고정 2개 + 재배치 · ${canvas}`, 'old', extra, o, area);
      const n = engine.smartLayout(extra, 'balanced', area);
      const { q } = rec('pin', `고정 2개 + 재배치 · ${canvas}`, 'new', n.widgets, n.layout, area);
      expect(q.violations).toEqual([]);
      for (const id of pinIds) expect(n.layout.items.find((i) => i.widgetId === id)).toMatchObject(s.layout.items.find((i) => i.widgetId === id)!);
    }
  });

  it('space shortage: stops cleanly, never squeezes below the minimum', () => {
    const area = areaOn('hd');
    let ws: WidgetInstance[] = [];
    let layout = computeLayout([], 'balanced', area);
    let refused = 0;
    for (let i = 0; i < 40; i++) {
      const w = mk(POOL[i % POOL.length], { id: `s${i}` } as Partial<WidgetInstance>);
      const r = engine.placeWithIntent({ widgets: ws, layout, mode: 'balanced', area }, w);
      // '추가 가능' 표시(가벼운 판정)와 실제 추가 결과가 항상 같아야 한다
      expect(placeNew({ widgets: ws, layout, mode: 'balanced', area }, w) !== null).toBe(r !== null);
      if (!r) { refused++; continue; }
      ws = r.widgets;
      layout = r.layout;
    }
    const { q } = rec('shortage', '40개 시도 (16:9)', 'new', ws, layout, area, { accepted: ws.length, refused });
    expect(q.violations).toEqual([]);
    expect(refused).toBeGreaterThan(0);
  });

  it('delete and repeated drag are local and reversible', () => {
    const area = areaOn('hd');
    const s = engine.smartLayout(widgets(9), 'balanced', area);
    const ctx = { widgets: s.widgets, layout: s.layout, mode: 'balanced' as const, area };
    const del = removeLocal(ctx, s.widgets[3].id)!;
    rows.push({ group: 'edit', scenario: '삭제 1개', method: 'new', moved: moved(s.layout.items, del.items), of: 8 });
    let l = s.layout;
    const [a, b] = [s.widgets[1].id, s.widgets[2].id];
    let swaps = 0;
    for (let i = 0; i < 10; i++) {
      const r = swapLocal({ ...ctx, layout: l }, a, b);
      if (!r) break;
      l = r;
      swaps++;
    }
    rows.push({ group: 'edit', scenario: '같은 두 위젯 10번 교환', method: 'new', swaps, restored: key(l) === key(s.layout) });
    if (swaps === 10) expect(key(l)).toBe(key(s.layout));
  });

  it('recommendations: diversity', () => {
    for (const id of ['finance', 'analytics', 'personal', 'project']) {
      const p = template(id);
      const area = editArea(p);
      const t = performance.now();
      const recs = engine.recommendLayouts(p.widgets, p.layoutMode, area);
      const ms = performance.now() - t;
      const shown = recs.filter((r) => !r.duplicateOf);
      let d = 0;
      let c = 0;
      for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) { d += engine.layoutDistance(shown[i].layout, shown[j].layout); c++; }
      rows.push({ group: 'recommend', scenario: id, method: 'new', shown: shown.length, of: recs.length, meanDistance: +(c ? d / c : 0).toFixed(3), ms: +ms.toFixed(1) });
      expect(shown.length).toBeGreaterThan(0);
    }
  });

  it('business templates on several canvases', () => {
    for (const id of ['finance', 'analytics', 'personal', 'project'])
      for (const canvas of CANVASES) {
        const p0 = template(id);
        const p = { ...p0, dashboard: { ...p0.dashboard, style: { ...p0.dashboard.style!, canvas } } };
        const area = editArea(p);
        const o = autoOrder(p.widgets);
        rec('template', `${id} · ${canvas}`, 'old', o, computeLayout(o, p.layoutMode, area), area);
        const s = timeIt(() => engine.smartLayout(p.widgets, p.layoutMode, area));
        const { q } = rec('template', `${id} · ${canvas}`, 'new', s.v.widgets, s.v.layout, area, { ms: +s.ms.toFixed(2), candidate: s.v.candidate });
        expect(q.violations.filter((v) => !v.startsWith('넣지 못한'))).toEqual([]);
      }
  });

  it('report', () => {
    if (process.env.BENCH) fs.writeFileSync(process.env.BENCH_OUT ?? 'scratch/composition-bench.json', JSON.stringify(rows, null, 1));
    expect(rows.length).toBeGreaterThan(0);
  });
});
