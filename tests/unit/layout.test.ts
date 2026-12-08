import { describe, expect, test } from 'vitest';
import { autoOrder, cellRect, computeLayout, heroTarget, insertionIndex, validateLayout } from '@/layout-engine';
import { demoWidgets } from '@/project-store/demo';
import { CAPTURE_RATIOS, contentArea, frameFor } from '@/canvas';
import { getTheme } from '@/theme-engine';
import { LAYOUT_META } from '@/widgets/meta';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import type { Importance, LayoutMode, LayoutResult, WidgetInstance, WidgetType } from '@/shared-types';

const MODES: LayoutMode[] = ['balanced', 'hero', 'compact'];
const TYPES: WidgetType[] = ['kpi', 'area', 'bar', 'donut', 'gauge', 'progress'];
const theme = getTheme('pearl-report');
const EDIT = { width: 1920, height: 1080 };
const area = (c = EDIT) => contentArea(theme, c);

function make(type: WidgetType, id: string, importance: Importance = 2): WidgetInstance {
  return { id, type, importance, ...WIDGET_REGISTRY[type].create(), placement: { size: 'auto' } } as WidgetInstance;
}

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 데모 위젯에서 n개(부족하면 종류를 돌려 가며 추가) */
function widgets(n: number): WidgetInstance[] {
  const base = autoOrder(demoWidgets());
  const out = base.slice(0, n);
  for (let i = out.length; i < n; i++) out.push(make(TYPES[i % TYPES.length], `x-${i}`));
  return out;
}

function pxSizes(r: LayoutResult, c = EDIT) {
  const f = frameFor(theme, c, r);
  return r.items.map((it) => ({ id: it.widgetId, ...cellRect(f, it) }));
}

describe('layout engine v0.2 — 개수 적응형 Bento', () => {
  test.each([1, 2, 3, 5, 8])('%i개: 겹침·경계 위반 없음, 빈칸 없이 16:9 영역을 채움, 편안한 최소 크기 충족', (n) => {
    for (const mode of MODES) {
      const ws = widgets(n);
      const r = computeLayout(ws, mode, area(), { allowGrow: true });
      expect(validateLayout(r.items, r.grid), `${mode}`).toEqual([]);
      expect(r.overflow).toEqual([]);
      expect(r.grid.rows).toBe(r.grid.baseRows); // 8개까지는 캔버스를 늘리지 않는다
      const filled = r.items.reduce((a, it) => a + it.w * it.h, 0);
      expect(filled, `${mode}: 빈칸`).toBe(r.grid.cols * r.grid.rows);
      if (mode !== 'compact') {
        for (const s of pxSizes(r)) {
          const m = LAYOUT_META[ws.find((w) => w.id === s.id)!.type];
          expect(s.width + 0.5, `${mode} ${s.id} 폭`).toBeGreaterThanOrEqual(m.comfort.w);
          expect(s.height + 0.5, `${mode} ${s.id} 높이`).toBeGreaterThanOrEqual(m.comfort.h);
        }
      }
    }
  });

  test('1개는 영역 전체, 2개는 나란히, 3개 이상은 같은 크기 카드 반복이 아님', () => {
    const one = computeLayout(widgets(1), 'balanced', area());
    expect(one.items[0]).toMatchObject({ x: 0, y: 0, w: one.grid.cols, h: one.grid.rows });
    const two = computeLayout(widgets(2), 'balanced', area());
    expect(two.items.every((it) => it.h === two.grid.rows)).toBe(true);
    for (const n of [3, 5, 8]) {
      const r = computeLayout(widgets(n), 'balanced', area());
      const sizes = new Set(r.items.map((it) => `${it.w}x${it.h}`));
      expect(sizes.size, `${n}개 크기 다양성`).toBeGreaterThan(1);
    }
  });

  test('결정적: 같은 입력이면 같은 결과', () => {
    for (const m of MODES) expect(computeLayout(widgets(7), m, area())).toEqual(computeLayout(widgets(7), m, area()));
  });

  test('Hero: 강조 대상이 균형 배치보다 큰 면적을 받는다', () => {
    const ws = widgets(7);
    const id = heroTarget(ws)!;
    const areaOf = (r: LayoutResult) => {
      const it = r.items.find((i) => i.widgetId === id)!;
      return it.w * it.h;
    };
    expect(areaOf(computeLayout(ws, 'hero', area()))).toBeGreaterThan(areaOf(computeLayout(ws, 'balanced', area())));
  });

  test('무작위 조합 300회: 1~12개, 모든 모드에서 겹침 없음·결정적', () => {
    const rand = rng(7);
    for (let n = 0; n < 300; n++) {
      const count = 1 + Math.floor(rand() * 12);
      const ws = Array.from({ length: count }, (_, i) => make(TYPES[Math.floor(rand() * TYPES.length)], `w-${i}`, (1 + Math.floor(rand() * 3)) as Importance));
      for (const mode of MODES) {
        const r = computeLayout(ws, mode, area(), { allowGrow: true });
        expect(validateLayout(r.items, r.grid), `${mode} #${n}`).toEqual([]);
        expect(r.items.length + r.overflow.length).toBe(count);
        expect(r.overflow).toEqual([]); // 확장 허용이면 잘라내지 않는다
      }
    }
  });

  test('공간이 부족하면: 압축 밀도 → (허용 시) 캔버스 확장 → (아니면) overflow 보고', () => {
    const many = widgets(20);
    const grown = computeLayout(many, 'balanced', area(), { allowGrow: true });
    expect(grown.overflow).toEqual([]);
    expect(grown.grid.rows).toBeGreaterThan(grown.grid.baseRows);
    expect(validateLayout(grown.items, grown.grid)).toEqual([]);
    const fixed = computeLayout(many, 'balanced', area(), { allowGrow: false });
    expect(fixed.overflow.length).toBeGreaterThan(0);
    expect(fixed.usedFallback).toBe(true);
    expect(validateLayout(fixed.items, fixed.grid)).toEqual([]);
  });

  test('고정 위젯은 자동 배치에서 움직이지 않는다', () => {
    const ws = widgets(6);
    const first = computeLayout(ws, 'balanced', area());
    const target = ws[3];
    const it = first.items.find((i) => i.widgetId === target.id)!;
    const pinned = ws.map((w) =>
      w.id === target.id ? { ...w, placement: { size: 'auto' as const, pin: { x: it.x, y: it.y, w: it.w, h: it.h, cols: first.grid.cols, rows: first.grid.baseRows } } } : w,
    );
    for (const mode of MODES) {
      for (const extra of [[], [make('bar', 'n-1')], [make('kpi', 'n-1'), make('donut', 'n-2')]]) {
        const r = computeLayout([...pinned, ...extra], mode, area());
        expect(r.items.find((i) => i.widgetId === target.id)).toMatchObject({ x: it.x, y: it.y, w: it.w, h: it.h });
        expect(validateLayout(r.items, r.grid)).toEqual([]);
      }
    }
    // 다른 그리드(다른 출력 비율)에서는 고정이 무시되고 보고된다
    const sq = computeLayout(pinned, 'balanced', area({ width: 1600, height: 1600 }));
    expect(sq.ignoredPins).toEqual([target.id]);
  });

  test('직접 조절한 크기(span)를 최대한 존중한다', () => {
    const ws = widgets(5);
    const id = ws[0].id;
    const withSpan = ws.map((w) => (w.id === id ? { ...w, placement: { size: 'auto' as const, span: { w: 8, h: 4 } } } : w));
    const r = computeLayout(withSpan, 'balanced', area());
    const it = r.items.find((i) => i.widgetId === id)!;
    expect(Math.abs(it.w - 8) + Math.abs(it.h - 4)).toBeLessThanOrEqual(2);
  });

  test('크기 등급: Wide는 가로로 길게, Tall은 세로로 길게', () => {
    const ws = widgets(5);
    const id = ws[2].id;
    const sized = (size: 'wide' | 'tall') => ws.map((w) => (w.id === id ? { ...w, placement: { size } } : w));
    const px = (size: 'wide' | 'tall') => pxSizes(computeLayout(sized(size), 'balanced', area())).find((s) => s.id === id)!;
    const wide = px('wide');
    const tall = px('tall');
    expect(wide.width / wide.height).toBeGreaterThan(tall.width / tall.height);
    expect(tall.height).toBeGreaterThan(tall.width * 0.9);
  });

  test('모든 Capture 비율에서 데모 7개 위젯이 겹침 없이 들어간다', () => {
    for (const r of CAPTURE_RATIOS.filter((x) => x.id !== 'canvas')) {
      const res = computeLayout(widgets(7), 'balanced', area(r.size), { allowGrow: false });
      expect(validateLayout(res.items, res.grid), r.id).toEqual([]);
      expect(res.overflow, r.id).toEqual([]);
    }
  });

  test('자동 정렬과 삽입 위치: 지표 → 차트 → 진행', () => {
    const ws = [make('progress', 'a'), make('area', 'b'), make('kpi', 'c')];
    expect(autoOrder(ws).map((w) => w.id)).toEqual(['c', 'b', 'a']);
    const ordered = autoOrder(ws);
    expect(insertionIndex(ordered, make('kpi', 'd'))).toBe(1);
    expect(insertionIndex(ordered, make('donut', 'e'))).toBe(2);
    expect(insertionIndex(ordered, make('progress', 'f'))).toBe(3);
  });

  test('8개 배치 계산은 50ms 이내', () => {
    const t = performance.now();
    for (const m of MODES) computeLayout(widgets(8), m, area());
    expect(performance.now() - t).toBeLessThan(150);
  });
});
