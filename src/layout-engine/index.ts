// Layout Engine v0.1 — 12열 규칙 기반 자동 배치
// 원칙: 결정적(같은 입력 → 같은 결과), 겹침 없음, 캔버스 밖으로 나가지 않음,
// 넣을 수 없으면 잘라내지 않고 overflow로 보고한다.
//
// 구조: [지표 띠(KPI·진행)] + [차트 영역]
//  - Balanced: 권장 폭으로 줄을 만들고 남는 열·행을 고르게 나눈다.
//  - Hero: 가장 중요한 차트가 차트 영역 왼쪽 전체 높이를 차지하고, 나머지는 오른쪽에 쌓는다.
//  - Compact: 모든 위젯을 최소 폭으로 촘촘하게 흘려 넣고, 남는 행은 비워 둔다(추가 공간).
import type { LayoutItem, LayoutMode, LayoutResult, WidgetInstance } from '@/shared-types';
import { LAYOUT_META, type LayoutMeta } from '@/widgets/meta';

export const COLS = 12;
export const ROWS = 8;

const meta = (w: WidgetInstance): LayoutMeta => LAYOUT_META[w.type];

function effectivePriority(w: WidgetInstance): number {
  return w.importance * 100 + meta(w).priority;
}

/** 배치 순서: 띠(지표 → 차트 → 진행) → 우선순위 → 추가된 순서. 안정 정렬. */
export function placementOrder(widgets: WidgetInstance[]): WidgetInstance[] {
  return widgets
    .map((w, i) => ({ w, i }))
    .sort((a, b) => {
      const ba = meta(a.w).band;
      const bb = meta(b.w).band;
      if (ba !== bb) return ba - bb;
      const d = effectivePriority(b.w) - effectivePriority(a.w);
      return d !== 0 ? d : a.i - b.i;
    })
    .map((x) => x.w);
}

const isChart = (w: WidgetInstance) => meta(w).band === 1;

/** Hero 대상: 차트 중 가장 우선순위가 높은 위젯. 차트가 없으면 가장 높은 위젯. */
export function heroTarget(widgets: WidgetInstance[]): string | null {
  const ordered = placementOrder(widgets);
  const charts = ordered.filter(isChart);
  const pool = charts.length ? charts : ordered;
  if (!pool.length) return null;
  let best = pool[0];
  for (const w of pool) if (effectivePriority(w) > effectivePriority(best)) best = w;
  return best.id;
}

interface Cell {
  w: WidgetInstance;
  width: number;
}
type Row = Cell[];

/** 폭 제약 안에서 순서대로 줄을 만든다. targetW가 넘치면 최소 폭으로라도 넣는다. */
function buildRows(items: WidgetInstance[], width: number, targetW: (w: WidgetInstance) => number, overflow: string[]): Row[] {
  const rows: Row[] = [];
  let row: Row = [];
  let used = 0;
  for (const w of items) {
    const min = meta(w).min.w;
    if (min > width) {
      overflow.push(w.id);
      continue;
    }
    const want = Math.max(min, Math.min(targetW(w), width));
    if (used + want <= width) {
      row.push({ w, width: want });
      used += want;
    } else if (row.length && used + min <= width) {
      row.push({ w, width: min });
      used += min;
    } else {
      if (row.length) rows.push(row);
      row = [{ w, width: want }];
      used = want;
    }
  }
  if (row.length) rows.push(row);
  return rows;
}

/** 남는 열을 왼쪽부터 한 칸씩 나눠 준다(최대 폭까지). */
function distributeWidth(row: Row, width: number) {
  let left = width - row.reduce((a, c) => a + c.width, 0);
  let progressed = true;
  while (left > 0 && progressed) {
    progressed = false;
    for (const c of row) {
      if (left <= 0) break;
      if (c.width < meta(c.w).max.w) {
        c.width++;
        left--;
        progressed = true;
      }
    }
  }
}

const rowMin = (r: Row) => Math.max(...r.map((c) => meta(c.w).min.h));
const rowPref = (r: Row) => Math.max(...r.map((c) => meta(c.w).preferred.h));
const rowMax = (r: Row) => Math.max(...r.map((c) => meta(c.w).max.h));

/**
 * 줄 높이 결정. target → 안 되면 min → 그래도 넘치면 뒤쪽 줄부터 overflow.
 * fill이 true면 남는 행을 줄마다 고르게 나눈다.
 */
function rowHeights(rows: Row[], available: number, target: (r: Row) => number, fill: boolean, overflow: string[]): { rows: Row[]; heights: number[] } {
  let heights = rows.map(target);
  if (heights.reduce((a, b) => a + b, 0) > available) heights = rows.map(rowMin);
  const kept: Row[] = [];
  const keptH: number[] = [];
  let used = 0;
  rows.forEach((r, i) => {
    if (used + heights[i] <= available) {
      kept.push(r);
      keptH.push(heights[i]);
      used += heights[i];
    } else r.forEach((c) => overflow.push(c.w.id));
  });
  if (fill) {
    let left = available - used;
    let progressed = true;
    while (left > 0 && progressed) {
      progressed = false;
      for (let i = 0; i < kept.length && left > 0; i++) {
        if (keptH[i] < rowMax(kept[i])) {
          keptH[i]++;
          left--;
          progressed = true;
        }
      }
    }
  }
  return { rows: kept, heights: keptH };
}

function emit(rows: Row[], heights: number[], x0: number, y0: number, out: LayoutItem[]) {
  let y = y0;
  rows.forEach((r, i) => {
    let x = x0;
    for (const c of r) {
      out.push({ widgetId: c.w.id, x, y, w: c.width, h: Math.min(heights[i], meta(c.w).max.h) });
      x += c.width;
    }
    y += heights[i];
  });
  return y - y0;
}

interface Attempt {
  items: LayoutItem[];
  overflow: string[];
}

/** 지표 띠: 높이 2(또는 hero 지표면 3) 줄. 차트 영역에 쓸 남은 행을 돌려준다. */
function layoutStrip(strip: WidgetInstance[], heroId: string | null, items: LayoutItem[], overflow: string[], maxRows: number): number {
  if (!strip.length) return 0;
  const target = (w: WidgetInstance) => (w.id === heroId ? meta(w).hero.w : meta(w).preferred.w);
  const rows = buildRows(strip, COLS, target, overflow);
  rows.forEach((r) => distributeWidth(r, COLS));
  const res = rowHeights(rows, maxRows, (r) => (r.some((c) => c.w.id === heroId) ? 3 : rowPref(r)), false, overflow);
  return emit(res.rows, res.heights, 0, 0, items);
}

function balanced(widgets: WidgetInstance[]): Attempt {
  const ordered = placementOrder(widgets);
  const items: LayoutItem[] = [];
  const overflow: string[] = [];
  const strip = ordered.filter((w) => !isChart(w));
  const charts = ordered.filter(isChart);
  // 차트 최소 높이(3)를 위한 자리를 먼저 남겨 둔다
  const stripRows = layoutStrip(strip, null, items, overflow, charts.length ? ROWS - 3 : ROWS);
  const rows = buildRows(charts, COLS, (w) => meta(w).preferred.w, overflow);
  rows.forEach((r) => distributeWidth(r, COLS));
  const res = rowHeights(rows, ROWS - stripRows, rowPref, true, overflow);
  emit(res.rows, res.heights, 0, stripRows, items);
  return { items, overflow };
}

function hero(widgets: WidgetInstance[]): Attempt {
  const ordered = placementOrder(widgets);
  const heroId = heroTarget(widgets);
  const heroW = ordered.find((w) => w.id === heroId);
  if (!heroW || !isChart(heroW)) {
    // 차트가 없으면 지표 띠에서 hero 지표를 크게
    const items: LayoutItem[] = [];
    const overflow: string[] = [];
    layoutStrip(ordered, heroId, items, overflow, ROWS);
    return { items, overflow };
  }
  const strip = ordered.filter((w) => !isChart(w));
  const rest = ordered.filter((w) => isChart(w) && w.id !== heroId);
  const hm = meta(heroW);

  let best: Attempt | null = null;
  // hero 폭을 넓은 쪽부터 줄여 가며, 나머지가 모두 들어가는 가장 넓은 hero를 고른다
  for (let hw = hm.hero.w; hw >= hm.min.w; hw--) {
    const items: LayoutItem[] = [];
    const overflow: string[] = [];
    const stripRows = layoutStrip(strip, null, items, overflow, ROWS - hm.min.h);
    const avail = ROWS - stripRows;
    const hh = Math.min(hm.max.h, avail);
    if (hh < hm.min.h) {
      overflow.push(heroW.id);
    } else {
      items.push({ widgetId: heroW.id, x: 0, y: stripRows, w: hw, h: hh });
    }
    const rightW = COLS - hw;
    if (rest.length) {
      if (rightW <= 0) rest.forEach((w) => overflow.push(w.id));
      else {
        const rows = buildRows(rest, rightW, (w) => meta(w).min.w, overflow);
        rows.forEach((r) => distributeWidth(r, rightW));
        const res = rowHeights(rows, avail, rowMin, true, overflow);
        emit(res.rows, res.heights, hw, stripRows, items);
      }
    } else if (hw < COLS) {
      // 차트가 hero 하나뿐이면 가능한 만큼 넓힌다
      items[items.length - 1].w = Math.min(hm.max.w, COLS);
    }
    const attempt = { items, overflow };
    if (!best || overflow.length < best.overflow.length) best = attempt;
    if (overflow.length === 0) break;
  }
  return best!;
}

function compact(widgets: WidgetInstance[]): Attempt {
  const ordered = placementOrder(widgets);
  const items: LayoutItem[] = [];
  const overflow: string[] = [];
  const rows = buildRows(ordered, COLS, (w) => meta(w).min.w, overflow);
  rows.forEach((r) => distributeWidth(r, COLS));
  const res = rowHeights(rows, ROWS, rowMin, false, overflow);
  emit(res.rows, res.heights, 0, 0, items);
  return { items, overflow };
}

export function computeLayout(widgets: WidgetInstance[], mode: LayoutMode): LayoutResult {
  const run = mode === 'hero' ? hero : mode === 'compact' ? compact : balanced;
  let res = run(widgets);
  let usedFallback = false;
  if (res.overflow.length && mode !== 'compact') {
    const alt = compact(widgets);
    if (alt.overflow.length < res.overflow.length) {
      res = alt;
      usedFallback = true;
    }
  }
  return { mode, items: res.items, overflow: res.overflow, usedFallback };
}

// ── 픽셀 좌표 ───────────────────────────────────────────────
export interface GridFrame {
  x: number;
  y: number;
  width: number;
  height: number;
  gap: number;
}

export function cellRect(frame: GridFrame, it: Pick<LayoutItem, 'x' | 'y' | 'w' | 'h'>) {
  const colW = (frame.width - frame.gap * (COLS - 1)) / COLS;
  const rowH = (frame.height - frame.gap * (ROWS - 1)) / ROWS;
  return {
    left: frame.x + it.x * (colW + frame.gap),
    top: frame.y + it.y * (rowH + frame.gap),
    width: it.w * colW + (it.w - 1) * frame.gap,
    height: it.h * rowH + (it.h - 1) * frame.gap,
  };
}

/** 검증용: 겹침·경계 위반이 없는지 */
export function validateLayout(items: LayoutItem[]): string[] {
  const errors: string[] = [];
  const grid = Array.from({ length: ROWS }, () => Array<boolean>(COLS).fill(false));
  for (const it of items) {
    if (it.w < 1 || it.h < 1 || it.x < 0 || it.y < 0 || it.x + it.w > COLS || it.y + it.h > ROWS) {
      errors.push(`${it.widgetId}: out of bounds`);
      continue;
    }
    let clash = false;
    for (let r = it.y; r < it.y + it.h; r++) for (let c = it.x; c < it.x + it.w; c++) if (grid[r][c]) clash = true;
    if (clash) errors.push(`${it.widgetId}: overlaps`);
    for (let r = it.y; r < it.y + it.h; r++) for (let c = it.x; c < it.x + it.w; c++) grid[r][c] = true;
  }
  return errors;
}
