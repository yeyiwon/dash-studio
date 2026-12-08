// 배치 품질 평가 — 여러 배치 후보를 같은 기준으로 비교하기 위한 점수.
// 반드시 지켜야 하는 조건(겹침·캔버스 밖·최소 크기·고정 위젯 이동·무단 확장·넣지 못한 위젯)은
// 점수가 아니라 '위반'으로 따로 돌려준다. 위반이 있는 후보는 고르지 않는다.
// 점수는 사용자에게 보여 주지 않는다(내부 비교·검증용).
import type { LayoutItem, WidgetInstance } from '@/shared-types';
import { LAYOUT_META } from '@/widgets/meta';
import { relatedness, semanticOf, weightOfImportance } from './semantics';
import type { LayoutArea } from './index';

export type Intent =
  | { kind: 'auto' }
  | { kind: 'top' | 'middle' | 'bottom' | 'left' | 'right' }
  | { kind: 'before' | 'after' | 'near'; target: string };

export interface QualityInput {
  items: LayoutItem[];
  widgets: WidgetInstance[];
  area: LayoutArea;
  grid: { cols: number; rows: number; baseRows: number };
  /** 이전 배치(보존 점수) */
  prev?: LayoutItem[];
  /** 위젯별 배치 의도 */
  intents?: Record<string, Intent>;
  /** 넣지 못한 위젯 */
  overflow?: string[];
  allowGrow?: boolean;
  /** 평가 가중치 바꾸기 — 나중에 사용자가 실제로 고른 배치로 순위를 학습할 때 이 값만 바꿔 끼운다 */
  weights?: Partial<Weights>;
}

export interface Quality {
  violations: string[];
  scores: {
    readability: number;
    hierarchy: number;
    balance: number;
    proportion: number;
    alignment: number;
    adjacency: number;
    space: number;
    intent: number | null;
    preservation: number | null;
  };
  total: number;
}

/**
 * 초기 가중치와 선정 이유 (합이 1일 필요는 없다 — 쓰인 항목의 가중치로 나눠 0~1로 정규화한다)
 *  · intent 0.30      사용자가 위치를 직접 골랐다면 그 뜻이 가장 앞선다
 *  · readability 0.18 숫자·그래프가 편안한 크기로 읽히는가가 보고 화면의 기본
 *  · proportion 0.18  늘어나거나 찌그러진 위젯은 한 개만 있어도 전체가 어색해 보인다
 *  · hierarchy 0.16   요약 → 분석 → 상세 순서와 중요도-면적 일치
 *  · alignment 0.16   기준선이 적을수록 정돈돼 보인다(업무 화면의 인상을 크게 좌우)
 *  · preservation 0.12 편집 중에는 기존 배치를 덜 흔드는 쪽이 예측 가능하다
 *  · balance 0.10     면적 배분·무게 중심 — 위 항목들과 겹치는 부분이 있어 낮게
 *  · adjacency 0.08   관련 위젯 인접 — 관련성 정보가 거칠어서 낮게
 *  · space 0.06       빈 공간 — 엔진이 대부분 칸을 채우므로 구별력이 낮다
 * 시각 품질을 숫자로 다 잴 수 있다고 보지 않는다: 이 점수는 후보 비교용이고, 최종 판단은 실제 화면 비교로 한다.
 */
export const DEFAULT_WEIGHTS = { readability: 0.18, hierarchy: 0.16, balance: 0.1, proportion: 0.18, alignment: 0.16, adjacency: 0.08, space: 0.06, intent: 0.3, preservation: 0.12 };
export type Weights = typeof DEFAULT_WEIGHTS;

export function pxGeometry(area: LayoutArea, grid: { cols: number; baseRows: number }) {
  const colPx = (area.width - area.gap * (grid.cols - 1)) / grid.cols;
  const rowPx = (area.height - area.gap * (grid.baseRows - 1)) / grid.baseRows;
  const span = (n: number, u: number) => n * u + (n - 1) * area.gap;
  return { colPx, rowPx, w: (n: number) => span(n, colPx), h: (n: number) => span(n, rowPx) };
}

const overlaps = (a: LayoutItem, b: LayoutItem) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** 두 사각형이 한 변을 맞대고 있는가(맞댄 길이 > 0) */
export function touching(a: LayoutItem, b: LayoutItem): boolean {
  const vert = (a.x + a.w === b.x || b.x + b.w === a.x) && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0;
  const horz = (a.y + a.h === b.y || b.y + b.h === a.y) && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0;
  return vert || horz;
}

/** 읽는 순서(위→아래, 왼쪽→오른쪽) */
export function readingOrder(items: LayoutItem[]): string[] {
  return [...items].sort((a, b) => a.y - b.y || a.x - b.x).map((i) => i.widgetId);
}

export function intentScore(it: LayoutItem, intent: Intent, items: LayoutItem[], grid: { cols: number; rows: number }): number {
  const cx = (it.x + it.w / 2) / grid.cols;
  const cy = (it.y + it.h / 2) / grid.rows;
  switch (intent.kind) {
    case 'auto':
      return 1;
    // 가장자리에 닿고, 중심도 그쪽 절반 안에 있어야 온전히 '그 위치'다
    case 'top':
      return (it.y === 0 ? 0.6 : 0) + 0.4 * Math.max(0, 1 - cy * 1.6);
    case 'bottom':
      return (it.y + it.h === grid.rows ? 0.6 : 0) + 0.4 * Math.max(0, 1 - (1 - cy) * 1.6);
    case 'left':
      return (it.x === 0 ? 0.6 : 0) + 0.4 * Math.max(0, 1 - cx * 1.6);
    case 'right':
      return (it.x + it.w === grid.cols ? 0.6 : 0) + 0.4 * Math.max(0, 1 - (1 - cx) * 1.6);
    case 'middle': {
      const d = Math.hypot(cx - 0.5, cy - 0.5);
      return Math.max(0, 1 - d * 2.2);
    }
    default: {
      const t = items.find((i) => i.widgetId === intent.target);
      if (!t) return 0;
      const near = touching(it, t);
      if (intent.kind === 'near') return near ? 1 : 0.2;
      const order = readingOrder(items);
      const di = order.indexOf(it.widgetId) - order.indexOf(t.widgetId);
      const ok = intent.kind === 'before' ? di === -1 : di === 1;
      return (ok ? 0.65 : (intent.kind === 'before' ? di < 0 : di > 0) ? 0.35 : 0) + (near ? 0.35 : 0);
    }
  }
}

export function evaluate(q: QualityInput): Quality {
  const { items, widgets, area, grid } = q;
  const byId = new Map(widgets.map((w) => [w.id, w]));
  const g = pxGeometry(area, grid);
  const violations: string[] = [];

  // ── 반드시 지킬 조건 ──
  for (const it of items) {
    if (it.x < 0 || it.y < 0 || it.w < 1 || it.h < 1 || it.x + it.w > grid.cols || it.y + it.h > grid.rows) violations.push(`${it.widgetId}: 캔버스 밖`);
    const w = byId.get(it.widgetId);
    if (w) {
      const f = LAYOUT_META[w.type].floor;
      if (g.w(it.w) + 0.5 < f.w || g.h(it.h) + 0.5 < f.h) violations.push(`${it.widgetId}: 최소 크기 미달`);
      const pin = w.placement?.pin;
      if (pin && pin.cols === grid.cols && pin.rows === grid.baseRows && (pin.x !== it.x || pin.y !== it.y || pin.w !== it.w || pin.h !== it.h)) violations.push(`${it.widgetId}: 고정 위젯 이동`);
    }
  }
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (overlaps(items[i], items[j])) violations.push(`${items[i].widgetId}·${items[j].widgetId}: 겹침`);
  if (!q.allowGrow && grid.rows > grid.baseRows) violations.push('캔버스 무단 확장');
  if (q.overflow?.length) violations.push(`넣지 못한 위젯 ${q.overflow.length}개`);
  const placed = items.filter((i) => byId.has(i.widgetId));
  if (placed.length < widgets.length - (q.overflow?.length ?? 0)) violations.push('배치되지 않은 위젯');

  const n = placed.length || 1;
  const px = placed.map((it) => ({ it, w: byId.get(it.widgetId)!, pw: g.w(it.w), ph: g.h(it.h) }));

  // 가독성: 편안한 크기를 얼마나 확보했는가
  const readability = px.reduce((a, p) => {
    const c = LAYOUT_META[p.w.type].comfort;
    return a + Math.min(1, p.pw / c.w) * Math.min(1, p.ph / c.h);
  }, 0) / n;

  // 정보 위계: (1) 권장 영역 순서(위→아래)  (2) 중요한 정보일수록 넓게
  let zc = 0;
  let zt = 0;
  let ic = 0;
  let itot = 0;
  for (let i = 0; i < px.length; i++)
    for (let j = 0; j < px.length; j++) {
      if (i === j) continue;
      const A = px[i];
      const B = px[j];
      const za = semanticOf(A.w).zone;
      const zb = semanticOf(B.w).zone;
      if (za < zb) {
        zt++;
        const ya = A.it.y + A.it.h / 2;
        const yb = B.it.y + B.it.h / 2;
        zc += ya < yb - 0.01 ? 1 : Math.abs(ya - yb) < 0.01 ? 0.5 : 0;
      }
      const ia = weightOfImportance(A.w) * LAYOUT_META[A.w.type].weight;
      const ib = weightOfImportance(B.w) * LAYOUT_META[B.w.type].weight;
      if (ia > ib * 1.25 && semanticOf(A.w).kind !== 'metric' && semanticOf(B.w).kind !== 'metric') {
        itot++;
        ic += A.pw * A.ph >= B.pw * B.ph * 0.95 ? 1 : 0;
      }
    }
  const hierarchy = 0.65 * (zt ? zc / zt : 1) + 0.35 * (itot ? ic / itot : 1);

  // 공간 균형: 중요도 대비 면적 배분 + 시각 무게 중심
  const want = px.map((p) => weightOfImportance(p.w) * LAYOUT_META[p.w.type].weight);
  const sw = want.reduce((a, b) => a + b, 0) || 1;
  const areas = px.map((p) => p.pw * p.ph);
  const sa = areas.reduce((a, b) => a + b, 0) || 1;
  const shareErr = px.reduce((a, _, i) => a + Math.abs(areas[i] / sa - want[i] / sw), 0) / 2;
  let mx = 0;
  let my = 0;
  px.forEach((p, i) => {
    const m = areas[i] * semanticOf(p.w).emphasis;
    mx += m * (p.it.x + p.it.w / 2);
    my += m * (p.it.y + p.it.h / 2);
  });
  const mtot = px.reduce((a, p, i) => a + areas[i] * semanticOf(p.w).emphasis, 0) || 1;
  const off = Math.hypot(mx / mtot / grid.cols - 0.5, (my / mtot / grid.rows - 0.5) * 0.6);
  const balance = Math.max(0, 1 - shareErr) * 0.7 + Math.max(0, 1 - off * 2.5) * 0.3;

  // 시각적 비율: 위젯별 권장 비율 범위 안인가
  // 평균과 함께 가장 나쁜 위젯도 본다 — 한 위젯이라도 심하게 늘어나면 전체가 어색해 보인다
  const fits = px.map((p) => {
    const [lo, hi] = LAYOUT_META[p.w.type].aspect;
    const r = p.pw / p.ph;
    const d = r < lo ? Math.log(lo / r) : r > hi ? Math.log(r / hi) : 0;
    return Math.exp(-2 * d);
  });
  const proportion = fits.length ? 0.5 * (fits.reduce((a, b) => a + b, 0) / n) + 0.5 * Math.min(...fits) : 1;

  // 여백과 정렬: 쓰인 세로·가로 기준선이 적을수록 정돈돼 보인다
  const xs = new Set<number>();
  const ys = new Set<number>();
  placed.forEach((i) => {
    xs.add(i.x);
    xs.add(i.x + i.w);
    ys.add(i.y);
    ys.add(i.y + i.h);
  });
  const ideal = 2 * Math.ceil(Math.sqrt(n)) + 2;
  const alignment = Math.min(1, ideal / (xs.size + ys.size));

  // 관련 정보 인접성
  let rs = 0;
  let rt = 0;
  for (let i = 0; i < px.length; i++)
    for (let j = i + 1; j < px.length; j++) {
      const r = relatedness(px[i].w, px[j].w);
      if (!r) continue;
      rt += r;
      if (touching(px[i].it, px[j].it)) rs += r;
    }
  const adjacency = rt ? rs / rt : 1;

  // 빈 공간
  const used = placed.reduce((a, i) => a + i.w * i.h, 0);
  const space = Math.max(0, 1 - 2 * (1 - used / (grid.cols * grid.baseRows)));

  // 배치 의도
  const intents = q.intents ? Object.entries(q.intents).filter(([, v]) => v.kind !== 'auto') : [];
  const intent = intents.length ? intents.reduce((a, [id, v]) => {
    const it = placed.find((i) => i.widgetId === id);
    return a + (it ? intentScore(it, v, placed, grid) : 0);
  }, 0) / intents.length : null;

  // 기존 배치 보존 (위치·크기 겹침 비율)
  let preservation: number | null = null;
  if (q.prev?.length) {
    let s = 0;
    let c = 0;
    for (const p of q.prev) {
      const it = placed.find((i) => i.widgetId === p.widgetId);
      if (!it) continue;
      const ix = Math.max(0, Math.min(p.x + p.w, it.x + it.w) - Math.max(p.x, it.x));
      const iy = Math.max(0, Math.min(p.y + p.h, it.y + it.h) - Math.max(p.y, it.y));
      const inter = ix * iy;
      s += inter / (p.w * p.h + it.w * it.h - inter);
      c++;
    }
    preservation = c ? s / c : 1;
  }

  const scores = { readability, hierarchy, balance, proportion, alignment, adjacency, space, intent, preservation };
  let tw = 0;
  let total = 0;
  for (const [k, v] of Object.entries(scores)) {
    if (v === null) continue;
    const w = q.weights?.[k as keyof Weights] ?? DEFAULT_WEIGHTS[k as keyof Weights];
    tw += w;
    total += w * v;
  }
  return { violations, scores, total: total / tw };
}
