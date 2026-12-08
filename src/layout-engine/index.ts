// Layout Engine v0.2 — 비율·개수 적응형 Bento 자동 배치
//
// 원칙
//  - 결정적: 같은 입력이면 항상 같은 결과.
//  - 겹침 없음, 영역 밖으로 나가지 않음, 글자를 줄이거나 잘라 넣지 않는다.
//  - 위젯 순서(사용자가 드래그로 바꿀 수 있음)를 존중한다. 앞 위젯일수록 왼쪽 위에 놓인다.
//
// 방식: 출력 영역을 길로틴(guillotine) 분할 — 사각형을 가로 또는 세로로 한 번씩 계속 자르는 방식 —
// 으로 나누고, 순서대로 이어진 위젯 묶음을 각 조각에 넣는 모든 경우를 동적 계획법으로 비교해
// 비용이 가장 낮은 배치를 고른다. 비용은 위젯별
//   (1) 권장 비율에서 벗어난 정도, (2) 중요도 대비 면적 배분, (3) 편안한 최소 크기 미달,
//   (4) 사용자가 직접 정한 크기와의 차이
// 의 합이다. 같은 크기 카드의 반복이 아니라 위젯 성격에 맞는 서로 다른 크기가 자연스럽게 나온다.
//
// 공간이 부족하면 순서대로: 편안한 크기 → 압축 밀도(최소 크기) → 캔버스 아래로 확장(허용 시) →
// 넣지 못한 위젯을 overflow로 보고(잘라내지 않음).
import type { GridRect, LayoutItem, LayoutMode, LayoutResult, WidgetInstance } from '@/shared-types';
import { LAYOUT_META, SIZE_CLASS } from '@/widgets/meta';

/** 그리드 한 칸의 목표 크기(px). 출력 영역 크기에 맞춰 열·행 수가 정해진다 */
const UNIT = 88;
const INF = Number.POSITIVE_INFINITY;

export interface LayoutArea {
  width: number;
  height: number;
  gap: number;
}

export interface LayoutOptions {
  /** 공간이 부족할 때 캔버스를 아래로 늘려도 되는가. 기본 아니오 — 사용자 승인 없이 캔버스를 늘리지 않는다 */
  allowGrow?: boolean;
  /** 이전 배치. keepSizes면 모든 위젯의 현재 크기를 부드럽게 유지하고, 크기 고정 위젯은 강하게 유지한다 */
  prev?: LayoutResult;
  keepSizes?: boolean;
  /** 위젯별 면적 배분 배수(배치 추천 프로필용). 기본 1 */
  weightOf?: (w: WidgetInstance) => number;
}

export function gridFor(area: LayoutArea): { cols: number; rows: number } {
  const cols = Math.max(4, Math.min(24, Math.round((area.width + area.gap) / (UNIT + area.gap))));
  const rows = Math.max(3, Math.min(24, Math.round((area.height + area.gap) / (UNIT + area.gap))));
  return { cols, rows };
}

/** 자동 정렬 순서: 지표 → 차트 → 진행, 같은 그룹 안에서는 중요도·우선순위. 안정 정렬 */
export function autoOrder<T extends WidgetInstance>(widgets: T[]): T[] {
  const key = (w: WidgetInstance) => LAYOUT_META[w.type].family;
  const pr = (w: WidgetInstance) => w.importance * 100 + LAYOUT_META[w.type].priority;
  return widgets
    .map((w, i) => ({ w, i }))
    .sort((a, b) => key(a.w) - key(b.w) || pr(b.w) - pr(a.w) || a.i - b.i)
    .map((x) => x.w);
}

/** 새 위젯을 넣을 자연스러운 위치: 같은 그룹의 마지막 뒤 */
export function insertionIndex(widgets: WidgetInstance[], incoming: WidgetInstance): number {
  const fam = LAYOUT_META[incoming.type].family;
  let idx = 0;
  widgets.forEach((w, i) => {
    if (LAYOUT_META[w.type].family <= fam) idx = i + 1;
  });
  return idx;
}

/** Hero 모드에서 강조할 위젯: 중요도 × 가중치가 가장 큰 위젯(동률이면 앞 순서) */
export function heroTarget(widgets: WidgetInstance[]): string | null {
  let best: WidgetInstance | null = null;
  let bestScore = -1;
  for (const w of widgets) {
    const s = w.importance * LAYOUT_META[w.type].weight * (LAYOUT_META[w.type].family === 1 ? 1.5 : 1);
    if (s > bestScore) {
      best = w;
      bestScore = s;
    }
  }
  return best?.id ?? null;
}

// ── 비용 모델 ───────────────────────────────────────────────
interface Spec {
  id: string;
  min: { w: number; h: number };
  comfort: { w: number; h: number };
  aspect: [number, number];
  target: number; // 목표 면적 px²
  span: { w: number; h: number } | null;
  /** span을 얼마나 강하게 지킬지 (기본 2.5, 크기 고정 40, 현재 크기 유지 1) */
  spanWeight: number;
}

interface Geometry {
  cols: number;
  rows: number;
  colPx: number;
  rowPx: number;
  gap: number;
}

const spanPx = (n: number, unit: number, gap: number) => n * unit + (n - 1) * gap;

function leafCost(s: Spec, gw: number, gh: number, g: Geometry, compact: boolean): number {
  const pw = spanPx(gw, g.colPx, g.gap);
  const ph = spanPx(gh, g.rowPx, g.gap);
  if (pw + 0.5 < s.min.w || ph + 0.5 < s.min.h) return INF;
  let c = 0;
  const a = pw / ph;
  const [lo, hi] = s.aspect;
  const off = a < lo ? Math.log(lo / a) : a > hi ? Math.log(a / hi) : 0;
  c += 3 * off;
  c += Math.abs(Math.log((pw * ph) / s.target));
  if (!compact && (pw < s.comfort.w || ph < s.comfort.h)) {
    c += 2 + 6 * Math.max(0, 1 - pw / s.comfort.w) + 6 * Math.max(0, 1 - ph / s.comfort.h);
  }
  if (s.span) c += s.spanWeight * (Math.abs(Math.log(gw / s.span.w)) + Math.abs(Math.log(gh / s.span.h)));
  return c;
}

/** 아무 위젯도 놓지 않는 빈 칸. 꼭 필요할 때(고정 위젯 주변 등)만 쓰이도록 비싸다 */
function emptyCost(gw: number, gh: number, g: Geometry) {
  return 1.5 + (10 * gw * gh) / (g.cols * g.rows);
}

// ── 크기만 보는 DP (장애물 없는 영역) ──────────────────────────
// best(i, j, w, h): 위젯 i..j(포함)를 w×h 칸에 넣는 최소 비용. j < i 는 빈 영역.
class Solver {
  private memo: Float64Array;
  private choice: Int32Array;
  private posMemo = new Map<string, { cost: number; plan: number[] }>();
  /** 위젯별 최소 칸 수(가로·세로·면적)의 누적 합 — 넣을 수 없는 영역을 바로 버리는 가지치기용 */
  private minArea: Float64Array;
  private minW: Int32Array;
  private minH: Int32Array;

  constructor(
    private specs: Spec[],
    private g: Geometry,
    private compact: boolean,
    private obstacles: GridRect[],
  ) {
    const n = Math.max(1, specs.length);
    const size = n * n * (g.cols + 1) * (g.rows + 1);
    this.memo = new Float64Array(size).fill(-1);
    this.choice = new Int32Array(size).fill(-1);
    const cells = (px: number, unit: number) => Math.max(1, Math.ceil((px - 0.5 + g.gap) / (unit + g.gap)));
    this.minW = Int32Array.from(specs, (s) => cells(s.min.w, g.colPx));
    this.minH = Int32Array.from(specs, (s) => cells(s.min.h, g.rowPx));
    this.minArea = new Float64Array(specs.length + 1);
    specs.forEach((_, i) => (this.minArea[i + 1] = this.minArea[i] + this.minW[i] * this.minH[i]));
  }

  /** i..j 위젯이 w×h 칸에 절대 들어갈 수 없는가 (필요 조건만 본다 — 결과는 바뀌지 않고 계산만 줄어든다) */
  private impossible(i: number, j: number, w: number, h: number) {
    if (this.minArea[j + 1] - this.minArea[i] > w * h) return true;
    for (let k = i; k <= j; k++) if (this.minW[k] > w || this.minH[k] > h) return true;
    return false;
  }

  private idx(i: number, j: number, w: number, h: number) {
    const n = Math.max(1, this.specs.length);
    return ((i * n + j) * (this.g.cols + 1) + w) * (this.g.rows + 1) + h;
  }

  best(i: number, j: number, w: number, h: number): number {
    if (j < i) return emptyCost(w, h, this.g);
    const k0 = this.idx(i, j, w, h);
    if (this.memo[k0] >= 0) return this.memo[k0];
    if (this.impossible(i, j, w, h)) {
      this.memo[k0] = INF;
      return INF;
    }
    let best = INF;
    let pick = -1;
    if (i === j) {
      best = leafCost(this.specs[i], w, h, this.g, this.compact);
      pick = 0;
    }
    // choice 인코딩: 1 + ((orient * 32 + cut) * 32 + (k - i + 1))
    for (let orient = 0; orient < 2; orient++) {
      const len = orient === 0 ? w : h;
      for (let cut = 1; cut < len; cut++) {
        for (let k = i - 1; k <= j; k++) {
          // 한쪽만 비는 분할은 위젯이 2개 이상일 때 의미가 없다 → 빈 쪽 허용은 하되 비용이 크다
          const a = orient === 0 ? this.best(i, k, cut, h) : this.best(i, k, w, cut);
          if (a >= best) continue;
          const b = orient === 0 ? this.best(k + 1, j, w - cut, h) : this.best(k + 1, j, w, h - cut);
          const c = a + b;
          if (c < best - 1e-9) {
            best = c;
            pick = 1 + ((orient * 32 + cut) * 32 + (k - i + 1));
          }
        }
      }
    }
    this.memo[k0] = best;
    this.choice[k0] = pick;
    return best;
  }

  emit(i: number, j: number, x: number, y: number, w: number, h: number, out: { idx: number; rect: GridRect }[]) {
    if (j < i) return;
    const pick = this.choice[this.idx(i, j, w, h)];
    if (pick === 0) {
      out.push({ idx: i, rect: { x, y, w, h } });
      return;
    }
    const p = pick - 1;
    const kk = (p % 32) + i - 1;
    const cut = Math.floor(p / 32) % 32;
    const orient = Math.floor(p / 1024);
    if (orient === 0) {
      this.emit(i, kk, x, y, cut, h, out);
      this.emit(kk + 1, j, x + cut, y, w - cut, h, out);
    } else {
      this.emit(i, kk, x, y, w, cut, out);
      this.emit(kk + 1, j, x, y + cut, w, h - cut, out);
    }
  }

  // ── 고정 위젯(장애물)이 있는 영역: 위치까지 보는 DP ──────────
  private inside(r: GridRect, x: number, y: number, w: number, h: number) {
    return r.x >= x && r.y >= y && r.x + r.w <= x + w && r.y + r.h <= y + h;
  }

  /** plan: [op, ...] 재구성을 위한 간단한 스택 표현 */
  solveAt(i: number, j: number, x: number, y: number, w: number, h: number): { cost: number; plan: number[] } {
    const obs = this.obstacles.filter((r) => this.inside(r, x, y, w, h));
    if (!obs.length) return { cost: this.best(i, j, w, h), plan: [0, i, j, x, y, w, h] };
    const key = `${i},${j},${x},${y},${w},${h}`;
    const hit = this.posMemo.get(key);
    if (hit) return hit;
    let res = { cost: INF, plan: [] as number[] };
    if (obs.length === 1 && obs[0].x === x && obs[0].y === y && obs[0].w === w && obs[0].h === h) {
      res = { cost: j < i ? 0 : INF, plan: [2] };
      this.posMemo.set(key, res);
      return res;
    }
    for (let orient = 0; orient < 2; orient++) {
      const len = orient === 0 ? w : h;
      for (let cut = 1; cut < len; cut++) {
        const line = (orient === 0 ? x : y) + cut;
        const crosses = obs.some((r) => (orient === 0 ? r.x < line && r.x + r.w > line : r.y < line && r.y + r.h > line));
        if (crosses) continue;
        for (let k = i - 1; k <= j; k++) {
          const A = orient === 0 ? this.solveAt(i, k, x, y, cut, h) : this.solveAt(i, k, x, y, w, cut);
          if (A.cost >= res.cost) continue;
          const B = orient === 0 ? this.solveAt(k + 1, j, x + cut, y, w - cut, h) : this.solveAt(k + 1, j, x, y + cut, w, h - cut);
          if (A.cost + B.cost < res.cost - 1e-9) res = { cost: A.cost + B.cost, plan: [1, A.plan.length, ...A.plan, ...B.plan] };
        }
      }
    }
    this.posMemo.set(key, res);
    return res;
  }

  emitPlan(plan: number[], out: { idx: number; rect: GridRect }[]): number {
    const op = plan[0];
    if (op === 0) {
      const [, i, j, x, y, w, h] = plan;
      this.emit(i, j, x, y, w, h, out);
      return 7;
    }
    if (op === 2) return 1;
    const lenA = plan[1];
    this.emitPlan(plan.slice(2, 2 + lenA), out);
    return 2 + lenA + this.emitPlan(plan.slice(2 + lenA), out);
  }
}

// ── 공개 API ────────────────────────────────────────────────
function buildSpecs(widgets: WidgetInstance[], mode: LayoutMode, compact: boolean, totalPx: number, opts: LayoutOptions = {}): Spec[] {
  const heroId = mode === 'hero' ? heroTarget(widgets) : null;
  const raw = widgets.map((w) => {
    const m = LAYOUT_META[w.type];
    const sc = SIZE_CLASS[w.placement?.size ?? 'auto'];
    let weight = m.weight * sc.weight * (w.importance === 3 ? 1.6 : w.importance === 1 ? 0.7 : 1);
    if (mode === 'compact') weight = Math.pow(weight, 0.35);
    if (w.id === heroId) weight *= 3.5;
    if (opts.weightOf) weight *= opts.weightOf(w);
    return { w, m, sc, weight };
  });
  const sum = raw.reduce((a, r) => a + r.weight, 0) || 1;
  return raw.map(({ w, m, sc, weight }) => ({
    id: w.id,
    min: compact || mode === 'compact' ? m.floor : m.comfort,
    comfort: mode === 'compact' ? m.floor : m.comfort,
    aspect: sc.aspect ?? m.aspect,
    target: (weight / sum) * totalPx,
    ...spanFor(w, opts),
  }));
}

function spanFor(w: WidgetInstance, opts: LayoutOptions): { span: { w: number; h: number } | null; spanWeight: number } {
  const prev = opts.prev?.items.find((i) => i.widgetId === w.id);
  // 크기 고정: 이전 크기를 거의 그대로
  if (w.placement?.lockSize && prev) return { span: { w: prev.w, h: prev.h }, spanWeight: 40 };
  if (w.placement?.span) return { span: w.placement.span, spanWeight: opts.keepSizes ? 14 : 2.5 };
  if (opts.keepSizes && prev) return { span: { w: prev.w, h: prev.h }, spanWeight: 0.6 };
  return { span: null, spanWeight: 0 };
}

function geometry(area: LayoutArea, cols: number, rows: number, baseRows: number): Geometry {
  const colPx = (area.width - area.gap * (cols - 1)) / cols;
  // 행 높이는 기본 영역 기준으로 고정한다 → 늘어난 행은 캔버스를 아래로 확장한다
  const rowPx = (area.height - area.gap * (baseRows - 1)) / baseRows;
  return { cols, rows, colPx, rowPx, gap: area.gap };
}

function attempt(widgets: WidgetInstance[], pinned: { w: WidgetInstance; r: GridRect }[], mode: LayoutMode, area: LayoutArea, cols: number, rows: number, baseRows: number, compact: boolean, opts: LayoutOptions = {}) {
  const g = geometry(area, cols, rows, baseRows);
  const totalPx = spanPx(cols, g.colPx, g.gap) * spanPx(rows, g.rowPx, g.gap) - pinned.reduce((a, p) => a + spanPx(p.r.w, g.colPx, g.gap) * spanPx(p.r.h, g.rowPx, g.gap), 0);
  const specs = buildSpecs(widgets, mode, compact, Math.max(1, totalPx), opts);
  const solver = new Solver(specs, g, compact, pinned.map((p) => p.r));
  const n = specs.length;
  const res = solver.solveAt(0, n - 1, 0, 0, cols, rows);
  if (!Number.isFinite(res.cost)) return null;
  const out: { idx: number; rect: GridRect }[] = [];
  solver.emitPlan(res.plan, out);
  const items: LayoutItem[] = out.map((o) => ({ widgetId: specs[o.idx].id, ...o.rect }));
  for (const p of pinned) items.push({ widgetId: p.w.id, ...p.r });
  return { items, cost: res.cost };
}

export function computeLayout(widgets: WidgetInstance[], mode: LayoutMode, area: LayoutArea, opts: LayoutOptions = {}): LayoutResult {
  const { cols, rows: baseRows } = gridFor(area);
  const ignoredPins: string[] = [];
  const pinned: { w: WidgetInstance; r: GridRect }[] = [];
  const free: WidgetInstance[] = [];
  for (const w of widgets) {
    const p = w.placement?.pin;
    const valid =
      p && p.cols === cols && p.rows === baseRows && p.x >= 0 && p.y >= 0 && p.x + p.w <= cols && p.y + p.h <= baseRows && !pinned.some((q) => overlaps(q.r, p));
    if (valid) pinned.push({ w, r: { x: p.x, y: p.y, w: p.w, h: p.h } });
    else {
      if (p) ignoredPins.push(w.id);
      free.push(w);
    }
  }

  const done = (items: LayoutItem[], rows: number, usedFallback: boolean, overflow: string[] = []): LayoutResult => ({
    mode,
    items,
    overflow,
    usedFallback,
    grid: { cols, rows, baseRows },
    ignoredPins,
  });

  if (!free.length) return done(pinned.map((p) => ({ widgetId: p.w.id, ...p.r })), baseRows, false);

  // 1) 편안한 크기 → 2) 압축 밀도(최소 크기)
  for (const compact of [false, true]) {
    if (compact && mode === 'compact') break; // 밀집 모드는 1)에서 이미 최소 크기를 쓴다
    const r = attempt(free, pinned, mode, area, cols, baseRows, baseRows, compact, opts);
    if (r) return done(r.items, baseRows, compact);
  }
  // 3) 캔버스를 아래로 확장 (압축 밀도 유지)
  if (opts.allowGrow) {
    for (let extra = 1; extra <= baseRows * 2; extra++) {
      const r = attempt(free, pinned, mode, area, cols, baseRows + extra, baseRows, true);
      if (r) return done(r.items, baseRows + extra, true);
    }
  }
  // 4) 뒤 순서 위젯부터 하나씩 빼며 들어가는 만큼만 배치, 나머지는 overflow로 보고
  const kept = [...free];
  const overflow: string[] = [];
  while (kept.length) {
    overflow.unshift(kept.pop()!.id);
    if (!kept.length) break;
    const r = attempt(kept, pinned, mode, area, cols, baseRows, baseRows, true);
    if (r) return done(r.items, baseRows, true, overflow);
  }
  return done(pinned.map((p) => ({ widgetId: p.w.id, ...p.r })), baseRows, true, overflow);
}

function overlaps(a: GridRect, b: GridRect) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// ── 픽셀 좌표 ───────────────────────────────────────────────
export interface GridFrame {
  x: number;
  y: number;
  width: number;
  /** 기본(확장 전) 영역 높이 */
  height: number;
  gap: number;
  cols: number;
  rows: number;
  baseRows: number;
}

export function cellRect(frame: GridFrame, it: Pick<LayoutItem, 'x' | 'y' | 'w' | 'h'>) {
  const colW = (frame.width - frame.gap * (frame.cols - 1)) / frame.cols;
  const rowH = (frame.height - frame.gap * (frame.baseRows - 1)) / frame.baseRows;
  return {
    left: frame.x + it.x * (colW + frame.gap),
    top: frame.y + it.y * (rowH + frame.gap),
    width: it.w * colW + (it.w - 1) * frame.gap,
    height: it.h * rowH + (it.h - 1) * frame.gap,
  };
}

/** 확장된 행 때문에 캔버스가 늘어나는 높이(px) */
export function extraHeight(frame: GridFrame) {
  const rowH = (frame.height - frame.gap * (frame.baseRows - 1)) / frame.baseRows;
  return Math.max(0, frame.rows - frame.baseRows) * (rowH + frame.gap);
}

/** 화면 좌표(그리드 영역 기준 px) → 그리드 칸 */
export function pointToCell(frame: GridFrame, px: number, py: number) {
  const colW = (frame.width - frame.gap * (frame.cols - 1)) / frame.cols;
  const rowH = (frame.height - frame.gap * (frame.baseRows - 1)) / frame.baseRows;
  return { c: Math.floor((px - frame.x) / (colW + frame.gap)), r: Math.floor((py - frame.y) / (rowH + frame.gap)), colW, rowH };
}

/** 검증용: 겹침·경계 위반이 없는지 */
export function validateLayout(items: LayoutItem[], grid: { cols: number; rows: number }): string[] {
  const errors: string[] = [];
  const cells = Array.from({ length: grid.rows }, () => Array<boolean>(grid.cols).fill(false));
  for (const it of items) {
    if (it.w < 1 || it.h < 1 || it.x < 0 || it.y < 0 || it.x + it.w > grid.cols || it.y + it.h > grid.rows) {
      errors.push(`${it.widgetId}: out of bounds`);
      continue;
    }
    let clash = false;
    for (let r = it.y; r < it.y + it.h; r++) for (let c = it.x; c < it.x + it.w; c++) if (cells[r][c]) clash = true;
    if (clash) errors.push(`${it.widgetId}: overlaps`);
    for (let r = it.y; r < it.y + it.h; r++) for (let c = it.x; c < it.x + it.w; c++) cells[r][c] = true;
  }
  return errors;
}

// ── 국소 편집: 사용자가 만든 배치를 최대한 유지한다 ─────────────────────
// 위젯을 추가·삭제·교환할 때 전체를 다시 계산하지 않고, 필요한 자리만 바꾼다.
// 전체 재구성은 사용자가 '자동 배치'를 눌렀을 때만 한다.

export interface EditContext {
  widgets: WidgetInstance[];
  layout: LayoutResult;
  mode: LayoutMode;
  area: LayoutArea;
}

function ctxSpecs(c: EditContext, widgets: WidgetInstance[], compact: boolean) {
  const g = geometry(c.area, c.layout.grid.cols, c.layout.grid.rows, c.layout.grid.baseRows);
  const totalPx = spanPx(g.cols, g.colPx, g.gap) * spanPx(g.rows, g.rowPx, g.gap);
  const specs = buildSpecs(widgets, c.mode, compact, totalPx);
  return { g, byId: new Map(specs.map((s) => [s.id, s])) };
}

const movable = (w: WidgetInstance | undefined) => !!w && !w.placement?.pin && !w.placement?.lockSize;

/** 위젯이 이 칸에서 읽을 수 있는 최소 크기(압축 밀도)를 만족하는가 */
export function fitsRect(c: EditContext, w: WidgetInstance, r: Pick<GridRect, 'w' | 'h'>): boolean {
  const { g, byId } = ctxSpecs(c, [...c.widgets.filter((x) => x.id !== w.id), w], true);
  return Number.isFinite(leafCost(byId.get(w.id)!, r.w, r.h, g, true));
}

/**
 * 삽입: 기존 위젯 하나의 칸을 둘로 나눠 새 위젯을 넣는다. 다른 위젯은 움직이지 않는다.
 * preferId가 있으면(드롭 위치·복제 원본) 그 위젯의 칸을 먼저 시도한다.
 * 편안한 크기 → 최소 가독 크기 순으로 찾고, 없으면 null.
 */
export function insertLocal(c: EditContext, incoming: WidgetInstance, preferId?: string): LayoutResult | null {
  for (const compact of [false, true]) {
    const opts = insertOptions(c, incoming, compact);
    const pools = preferId ? [opts.filter((o) => o.split === preferId), opts] : [opts];
    for (const pool of pools) {
      const best = pool.reduce<InsertOption | null>((b, o) => (!b || o.cost < b.cost - 1e-9 ? o : b), null);
      if (best) return best.layout;
    }
  }
  return null;
}

export interface InsertOption {
  /** 나눈 기존 위젯 */
  split: string;
  cost: number;
  layout: LayoutResult;
}

/** 국소 삽입 후보 전체: 고정되지 않은 각 위젯 칸을 가로·세로로 나누는 모든 경우 (최소 크기를 지키는 것만) */
export function insertOptions(c: EditContext, incoming: WidgetInstance, compact: boolean): InsertOption[] {
  const all = [...c.widgets, incoming];
  const byWidget = new Map(all.map((w) => [w.id, w]));
  const { g, byId } = ctxSpecs(c, all, compact);
  const sNew = byId.get(incoming.id)!;
  const out: InsertOption[] = [];
  for (const it of c.layout.items) {
    if (!movable(byWidget.get(it.widgetId))) continue;
    const sOld = byId.get(it.widgetId)!;
    const base = leafCost(sOld, it.w, it.h, g, compact);
    for (const orient of [0, 1] as const) {
      const len = orient === 0 ? it.w : it.h;
      for (let cut = 1; cut < len; cut++) {
        for (const newFirst of [false, true]) {
          const a = orient === 0 ? { x: it.x, y: it.y, w: cut, h: it.h } : { x: it.x, y: it.y, w: it.w, h: cut };
          const b = orient === 0 ? { x: it.x + cut, y: it.y, w: it.w - cut, h: it.h } : { x: it.x, y: it.y + cut, w: it.w, h: it.h - cut };
          const [ro, rn] = newFirst ? [b, a] : [a, b];
          const co = leafCost(sOld, ro.w, ro.h, g, compact);
          const cn = leafCost(sNew, rn.w, rn.h, g, compact);
          if (!Number.isFinite(co) || !Number.isFinite(cn)) continue;
          out.push({
            split: it.widgetId,
            cost: co + cn - base,
            layout: { ...c.layout, items: [...c.layout.items.map((x) => (x.widgetId === it.widgetId ? { ...x, ...ro } : x)), { widgetId: incoming.id, ...rn }], overflow: [], usedFallback: compact },
          });
        }
      }
    }
  }
  return out;
}

/**
 * 띠(band) 배치: 위젯 묶음을 위→아래(dir 'col') 또는 왼쪽→오른쪽(dir 'row') 띠로 나눠 넣는다.
 * 각 띠의 높이(너비)는 모든 정수 분할을 비교해 비용이 가장 낮은 것을 고른다. 고정 위젯이 있으면 쓰지 않는다.
 * 의미 영역(요약 → 분석 → 상세)을 그대로 지키는 후보를 만들 때 쓴다.
 */
export function bandLayout(groups: WidgetInstance[][], dir: 'col' | 'row', mode: LayoutMode, area: LayoutArea, opts: LayoutOptions = {}): LayoutResult | null {
  const bands = groups.filter((g) => g.length);
  const { cols, rows } = gridFor(area);
  if (!bands.length || bands.length > 4) return null;
  const all = bands.flat();
  if (all.some((w) => w.placement?.pin)) return null;
  const g = geometry(area, cols, rows, rows);
  const len = dir === 'col' ? rows : cols;
  for (const compact of mode === 'compact' ? [false] : [false, true]) {
    const totalPx = spanPx(cols, g.colPx, g.gap) * spanPx(rows, g.rowPx, g.gap);
    const specs = buildSpecs(all, mode, compact, totalPx, opts);
    let k = 0;
    const solvers = bands.map((b) => {
      const s = new Solver(specs.slice(k, k + b.length), g, compact, []);
      k += b.length;
      return s;
    });
    let best: { cost: number; sizes: number[] } | null = null;
    const rec = (i: number, left: number, sizes: number[], cost: number) => {
      if (best && cost >= best.cost) return;
      if (i === bands.length - 1) {
        const c = cost + (dir === 'col' ? solvers[i].best(0, bands[i].length - 1, cols, left) : solvers[i].best(0, bands[i].length - 1, left, rows));
        if (Number.isFinite(c) && (!best || c < best.cost)) best = { cost: c, sizes: [...sizes, left] };
        return;
      }
      for (let s = 1; s <= left - (bands.length - 1 - i); s++) {
        const c = dir === 'col' ? solvers[i].best(0, bands[i].length - 1, cols, s) : solvers[i].best(0, bands[i].length - 1, s, rows);
        if (!Number.isFinite(c)) continue;
        rec(i + 1, left - s, [...sizes, s], cost + c);
      }
    };
    rec(0, len, [], 0);
    if (!best) continue;
    const items: LayoutItem[] = [];
    let off = 0;
    k = 0;
    (best as { sizes: number[] }).sizes.forEach((size, i) => {
      const out: { idx: number; rect: GridRect }[] = [];
      if (dir === 'col') solvers[i].emit(0, bands[i].length - 1, 0, off, cols, size, out);
      else solvers[i].emit(0, bands[i].length - 1, off, 0, size, rows, out);
      for (const o of out) items.push({ widgetId: bands[i][o.idx].id, ...o.rect });
      off += size;
    });
    return { mode, items, overflow: [], usedFallback: compact, grid: { cols, rows, baseRows: rows }, ignoredPins: [] };
  }
  return null;
}

/**
 * 삭제: 빈 칸의 한 변에 붙은 이웃들이 그 변을 정확히 덮으면, 그 이웃들을 늘려 빈 칸을 채운다.
 * 가장 비용이 작은 변을 고르고, 가능한 변이 없으면 null.
 */
export function removeLocal(c: EditContext, id: string): LayoutResult | null {
  const R = c.layout.items.find((i) => i.widgetId === id);
  if (!R) return { ...c.layout };
  const rest = c.layout.items.filter((i) => i.widgetId !== id);
  const widgets = c.widgets.filter((w) => w.id !== id);
  const byWidget = new Map(widgets.map((w) => [w.id, w]));
  const { g, byId } = ctxSpecs({ ...c, widgets }, widgets, true);
  let best: { cost: number; items: LayoutItem[] } | null = null;
  const sides = [
    { pick: (i: LayoutItem) => i.x + i.w === R.x && i.y >= R.y && i.y + i.h <= R.y + R.h, cover: (g2: LayoutItem[]) => g2.reduce((a, i) => a + i.h, 0) === R.h, grow: (i: LayoutItem) => ({ ...i, w: i.w + R.w }) },
    { pick: (i: LayoutItem) => i.x === R.x + R.w && i.y >= R.y && i.y + i.h <= R.y + R.h, cover: (g2: LayoutItem[]) => g2.reduce((a, i) => a + i.h, 0) === R.h, grow: (i: LayoutItem) => ({ ...i, x: i.x - R.w, w: i.w + R.w }) },
    { pick: (i: LayoutItem) => i.y + i.h === R.y && i.x >= R.x && i.x + i.w <= R.x + R.w, cover: (g2: LayoutItem[]) => g2.reduce((a, i) => a + i.w, 0) === R.w, grow: (i: LayoutItem) => ({ ...i, h: i.h + R.h }) },
    { pick: (i: LayoutItem) => i.y === R.y + R.h && i.x >= R.x && i.x + i.w <= R.x + R.w, cover: (g2: LayoutItem[]) => g2.reduce((a, i) => a + i.w, 0) === R.w, grow: (i: LayoutItem) => ({ ...i, y: i.y - R.h, h: i.h + R.h }) },
  ];
  for (const side of sides) {
    const group = rest.filter(side.pick);
    if (!group.length || !side.cover(group) || group.some((i) => !movable(byWidget.get(i.widgetId)))) continue;
    const grown = group.map(side.grow);
    const cost = grown.reduce((a, i) => a + leafCost(byId.get(i.widgetId)!, i.w, i.h, g, true), 0);
    if (!Number.isFinite(cost)) continue;
    if (!best || cost < best.cost) best = { cost, items: rest.map((i) => grown.find((x) => x.widgetId === i.widgetId) ?? i) };
  }
  return best ? { ...c.layout, items: best.items, overflow: [] } : null;
}

/** 교환: 두 위젯의 칸을 맞바꾼다. 고정 위젯이거나 바뀐 칸에서 최소 크기를 못 지키면 null */
export function swapLocal(c: EditContext, a: string, b: string): LayoutResult | null {
  const A = c.layout.items.find((i) => i.widgetId === a);
  const B = c.layout.items.find((i) => i.widgetId === b);
  const wa = c.widgets.find((w) => w.id === a);
  const wb = c.widgets.find((w) => w.id === b);
  if (!A || !B || !wa || !wb || wa.placement?.pin || wb.placement?.pin) return null;
  if (!fitsRect(c, wa, B) || !fitsRect(c, wb, A)) return null;
  return { ...c.layout, items: c.layout.items.map((i) => (i.widgetId === a ? { ...B, widgetId: a } : i.widgetId === b ? { ...A, widgetId: b } : i)) };
}

/**
 * 추가 가능 여부: 국소 삽입이 되거나, 고정되지 않은 위젯을 다시 배치하면 캔버스 안에 들어가는가.
 * 위젯 개수가 아니라 실제 크기·비율·최소 가독 크기로 판단한다.
 */
export function placeNew(c: EditContext, incoming: WidgetInstance, preferId?: string): { layout: LayoutResult; local: boolean } | null {
  const local = insertLocal(c, incoming, preferId);
  if (local) return { layout: local, local: true };
  const full = computeLayout([...c.widgets, incoming], c.mode, c.area, { prev: c.layout, keepSizes: true });
  return full.overflow.length ? null : { layout: full, local: false };
}
