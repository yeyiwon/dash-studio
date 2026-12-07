import { describe, expect, test } from 'vitest';
import { COLS, ROWS, cellRect, computeLayout, heroTarget, validateLayout } from '@/layout-engine';
import { demoWidgets } from '@/project-store/demo';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import type { Importance, LayoutMode, WidgetInstance, WidgetType } from '@/shared-types';

const MODES: LayoutMode[] = ['balanced', 'hero', 'compact'];
const TYPES: WidgetType[] = ['kpi', 'area', 'bar', 'donut', 'gauge', 'progress'];

function make(type: WidgetType, id: string, importance: Importance = 2): WidgetInstance {
  return { id, type, importance, ...WIDGET_REGISTRY[type].create() } as WidgetInstance;
}

// 결정적 의사난수 (mulberry32)
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('layout engine v0.1', () => {
  test.each(MODES)('demo — %s: 겹침·경계 위반 없음, 공간 부족 없음', (mode) => {
    const r = computeLayout(demoWidgets(), mode);
    expect(validateLayout(r.items)).toEqual([]);
    expect(r.overflow).toEqual([]);
    expect(r.items).toHaveLength(7);
  });

  test.each(MODES)('%s: 같은 입력이면 같은 결과', (mode) => {
    expect(computeLayout(demoWidgets(), mode)).toEqual(computeLayout(demoWidgets(), mode));
  });

  test('세 방식의 결과가 서로 다르다', () => {
    const [a, b, c] = MODES.map((m) => JSON.stringify(computeLayout(demoWidgets(), m).items));
    expect(new Set([a, b, c]).size).toBe(3);
  });

  test('hero: 강조 대상이 가장 큰 면적을 가진다', () => {
    const ws = demoWidgets();
    const r = computeLayout(ws, 'hero');
    const id = heroTarget(ws);
    const area = (it: { w: number; h: number }) => it.w * it.h;
    const hero = r.items.find((i) => i.widgetId === id)!;
    for (const it of r.items) expect(area(hero)).toBeGreaterThanOrEqual(area(it));
  });

  test('모든 위젯은 배치되거나 overflow로 보고된다 — 조용히 사라지지 않음 (무작위 500회)', () => {
    const rand = rng(20261207);
    for (let n = 0; n < 500; n++) {
      const count = 1 + Math.floor(rand() * 16);
      const ws = Array.from({ length: count }, (_, i) => make(TYPES[Math.floor(rand() * TYPES.length)], `w-${i + 1}`, (1 + Math.floor(rand() * 3)) as Importance));
      for (const mode of MODES) {
        const r = computeLayout(ws, mode);
        expect(validateLayout(r.items), `${mode} #${n}`).toEqual([]);
        const seen = [...r.items.map((i) => i.widgetId), ...r.overflow].sort();
        expect(seen).toEqual(ws.map((w) => w.id).sort());
        for (const it of r.items) {
          const m = WIDGET_REGISTRY[ws.find((w) => w.id === it.widgetId)!.type].layout;
          expect(it.w).toBeGreaterThanOrEqual(m.min.w);
          expect(it.h).toBeGreaterThanOrEqual(m.min.h);
          expect(it.w).toBeLessThanOrEqual(m.max.w);
          expect(it.h).toBeLessThanOrEqual(m.max.h);
        }
      }
    }
  });

  test('공간이 모자라면 overflow를 보고한다', () => {
    const ws = Array.from({ length: 20 }, (_, i) => make('area', `w-${i + 1}`));
    const r = computeLayout(ws, 'balanced');
    expect(r.overflow.length).toBeGreaterThan(0);
    expect(r.items.length + r.overflow.length).toBe(20);
  });

  test('위젯 하나 추가·삭제 후에도 유효하다', () => {
    const ws = demoWidgets();
    for (const t of TYPES) {
      const added = [...ws, make(t, 'w-99')];
      for (const m of MODES) expect(validateLayout(computeLayout(added, m).items)).toEqual([]);
    }
    for (const w of ws) {
      const removed = ws.filter((x) => x.id !== w.id);
      for (const m of MODES) expect(computeLayout(removed, m).overflow).toEqual([]);
    }
  });

  test('cellRect: 12열 전체 폭이 프레임 폭과 같다', () => {
    const frame = { x: 64, y: 172, width: 1792, height: 856, gap: 24 };
    const full = cellRect(frame, { x: 0, y: 0, w: COLS, h: ROWS });
    expect(full.left).toBe(64);
    expect(full.width).toBeCloseTo(1792, 6);
    expect(full.height).toBeCloseTo(856, 6);
  });
});
