import { describe, expect, test } from 'vitest';
import { computeLayout, insertLocal, placeNew, removeLocal, swapLocal, validateLayout, type EditContext } from '@/layout-engine';
import { contentArea, frameFor } from '@/canvas';
import { cellRect } from '@/layout-engine';
import { pearlReport } from '@/theme-engine';
import { demoWidgets } from '@/project-store/demo';
import { LAYOUT_META } from '@/widgets/meta';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import type { WidgetInstance, WidgetType } from '@/shared-types';

const area = contentArea(pearlReport, pearlReport.canvas);
const make = (type: WidgetType, id: string) => ({ id, type, importance: 2, ...WIDGET_REGISTRY[type].create(), placement: { size: 'auto' } }) as WidgetInstance;
function ctx(widgets: WidgetInstance[]): EditContext {
  return { widgets, layout: computeLayout(widgets, 'balanced', area), mode: 'balanced', area };
}
const TYPES: WidgetType[] = ['kpi', 'bar', 'donut', 'progress', 'line', 'checklist', 'clock', 'table'];

describe('Smart Capacity', () => {
  test('국소 삽입: 한 칸만 나뉘고 나머지 위젯은 그대로', () => {
    const c = ctx(demoWidgets());
    const next = insertLocal(c, make('kpi', 'n1'))!;
    expect(next).not.toBeNull();
    expect(validateLayout(next.items, next.grid)).toEqual([]);
    const changed = c.layout.items.filter((i) => {
      const j = next.items.find((x) => x.widgetId === i.widgetId)!;
      return j.x !== i.x || j.y !== i.y || j.w !== i.w || j.h !== i.h;
    });
    expect(changed.length).toBe(1);
    expect(next.items.reduce((a, i) => a + i.w * i.h, 0)).toBe(next.grid.cols * next.grid.rows);
  });

  test('드롭 위치를 지정하면 그 위젯의 칸을 나눈다', () => {
    const c = ctx(demoWidgets());
    const target = c.layout.items.find((i) => i.w * i.h >= 20)!;
    const next = insertLocal(c, make('kpi', 'n1'), target.widgetId)!;
    const after = next.items.find((i) => i.widgetId === target.widgetId)!;
    expect(after.w * after.h).toBeLessThan(target.w * target.h);
  });

  test('국소 삭제: 이웃이 빈 칸을 흡수하고 영역을 빈틈없이 채운다', () => {
    const c = ctx(demoWidgets());
    for (const it of c.layout.items) {
      const r = removeLocal(c, it.widgetId);
      if (!r) continue;
      expect(validateLayout(r.items, r.grid)).toEqual([]);
      expect(r.items.reduce((a, i) => a + i.w * i.h, 0)).toBe(r.grid.cols * r.grid.rows);
    }
  });

  test('계속 추가하면 어느 순간 거부된다 — 캔버스를 늘리거나 겹치거나 최소 크기 아래로 줄이지 않는다', () => {
    let widgets: WidgetInstance[] = [];
    let layout = computeLayout(widgets, 'balanced', area);
    let n = 0;
    for (; n < 60; n++) {
      const w = make(TYPES[n % TYPES.length], `x${n}`);
      const placed = placeNew({ widgets, layout, mode: 'balanced', area }, w);
      if (!placed) break;
      widgets = [...widgets, w];
      layout = placed.layout;
      expect(validateLayout(layout.items, layout.grid)).toEqual([]);
      expect(layout.grid.rows).toBe(layout.grid.baseRows);
      const f = frameFor(pearlReport, pearlReport.canvas, layout);
      for (const it of layout.items) {
        const r = cellRect(f, it);
        const m = LAYOUT_META[widgets.find((x) => x.id === it.widgetId)!.type];
        expect(r.width + 0.5).toBeGreaterThanOrEqual(m.floor.w);
        expect(r.height + 0.5).toBeGreaterThanOrEqual(m.floor.h);
      }
    }
    expect(n).toBeGreaterThan(8);
    expect(n).toBeLessThan(60);
  });

  test('교환: 고정 위젯이나 최소 크기를 못 지키는 교환은 거부', () => {
    const ws = demoWidgets();
    const c = ctx(ws);
    const [a, b] = [c.layout.items[0].widgetId, c.layout.items[1].widgetId];
    const ok = swapLocal(c, a, b);
    if (ok) {
      expect(ok.items.find((i) => i.widgetId === a)).toMatchObject({ x: c.layout.items[1].x, y: c.layout.items[1].y });
    }
    const pinned = ws.map((w) => (w.id === a ? { ...w, placement: { size: 'auto' as const, pin: { ...c.layout.items[0], cols: 1, rows: 1 } } } : w));
    expect(swapLocal({ ...c, widgets: pinned }, a, b)).toBeNull();
  });

  test('크기 고정 위젯은 전체 재배치에서도 크기를 유지한다', () => {
    const ws = demoWidgets();
    const c = ctx(ws);
    const it = c.layout.items[2];
    const locked = ws.map((w) => (w.id === it.widgetId ? { ...w, placement: { size: 'auto' as const, lockSize: true } } : w));
    const re = computeLayout([...locked, make('bar', 'n2')], 'hero', area, { prev: c.layout });
    const after = re.items.find((i) => i.widgetId === it.widgetId)!;
    expect([after.w, after.h]).toEqual([it.w, it.h]);
  });
});
