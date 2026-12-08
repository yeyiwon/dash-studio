// Intelligent Layout Engine — 여러 배치 후보를 만들고 같은 기준으로 평가해 고른다.
//
// 후보 생성기 (모두 결정적):
//   · 기존 동적 계획 배치(길로틴 분할)를 순서·면적 배분을 바꿔 여러 번
//   · 의미 영역 띠 배치: 요약(위) → 분석(가운데) → 상세(아래) 를 띠로 나눈 뒤 띠마다 최적 분할
//   · 보고서 틀(presets)
// 평가: quality.ts — 반드시 지킬 조건(겹침·밖·최소 크기·고정 이동·무단 확장·넣지 못함)을 어긴 후보는 버리고,
// 남은 후보를 가독성·위계·균형·비율·정렬·인접성·의도·보존 점수로 비교한다.
// 일반 사용자에게는 점수·가중치를 보여 주지 않는다. 결과만 보여 준다.
import type { LayoutItem, LayoutMode, LayoutResult, WidgetInstance } from '@/shared-types';
import { LAYOUT_META } from '@/widgets/meta';
import { autoOrder, bandLayout, computeLayout, insertionIndex, insertOptions, type EditContext, type LayoutArea, type LayoutOptions } from './index';
import { presetLayout } from './presets';
import { evaluate, readingOrder, type Intent, type Quality } from './quality';
import { semanticOf, semanticOrder } from './semantics';

export type { Intent } from './quality';

export interface Candidate {
  id: string;
  widgets: WidgetInstance[];
  layout: LayoutResult;
  quality: Quality;
}

interface GenOpts {
  prev?: LayoutResult;
  keepSizes?: boolean;
  allowGrow?: boolean;
  intents?: Record<string, Intent>;
}

const byReading = (widgets: WidgetInstance[], items: LayoutItem[]) => {
  const order = readingOrder(items);
  const rank = new Map(order.map((id, i) => [id, i]));
  return [...widgets].sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9));
};

function zones(ws: WidgetInstance[]) {
  const o = semanticOrder(ws);
  return [0, 1, 2].map((z) => o.filter((w) => semanticOf(w).zone === z));
}

function score(widgets: WidgetInstance[], layout: LayoutResult, area: LayoutArea, o: GenOpts): Quality {
  return evaluate({ items: layout.items, widgets, area, grid: layout.grid, prev: o.prev?.items, intents: o.intents, overflow: layout.overflow, allowGrow: o.allowGrow });
}

/** 같은 위젯·같은 캔버스에 대한 배치 후보들 (위반이 있는 후보도 포함 — 고르는 쪽에서 거른다) */
export function generateCandidates(widgets: WidgetInstance[], mode: LayoutMode, area: LayoutArea, o: GenOpts = {}): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  const lo: LayoutOptions = { prev: o.prev, keepSizes: o.keepSizes, allowGrow: o.allowGrow };
  const push = (id: string, layout: LayoutResult | null) => {
    if (!layout) return;
    const key = [...layout.items].sort((a, b) => a.widgetId.localeCompare(b.widgetId)).map((i) => `${i.widgetId}:${i.x},${i.y},${i.w},${i.h}`).join('|');
    if (seen.has(key)) return;
    seen.add(key);
    const ws = byReading(widgets, layout.items);
    out.push({ id, widgets: ws, layout, quality: score(ws, layout, area, o) });
  };
  push('auto-order', computeLayout(autoOrder(widgets), mode, area, lo));
  push('current', computeLayout(widgets, mode, area, lo));
  push('semantic', computeLayout(semanticOrder(widgets), mode, area, lo));
  const [z0, z1, z2] = zones(widgets);
  push('zones', bandLayout([z0, z1, z2], 'col', mode, area, lo));
  push('zones-top', bandLayout([z0, [...z1, ...z2]], 'col', mode, area, lo));
  // 지표와 대표 추세를 같은 윗줄에 (지표가 한두 개일 때 지표 혼자 한 줄을 차지하며 늘어나지 않게)
  if (z1.length) push('zones-lead', bandLayout([[...z0, z1[0]], [...z1.slice(1), ...z2]], 'col', mode, area, lo));
  push('zones-bottom', bandLayout([[...z0, ...z1], z2], 'col', mode, area, lo));
  if (!o.keepSizes && widgets.length >= 4) {
    for (const id of ['executive', 'financial', 'editorial', 'bento'] as const) push(`preset-${id}`, presetLayout(widgets, id, area, mode).layout);
  }
  return out;
}

/** 다른 후보로 바꿀 만큼의 최소 점수 차 */
const MARGIN = 0.015;

function pick(cands: Candidate[], bonus: (c: Candidate) => number = () => 0): Candidate | null {
  let best: Candidate | null = null;
  let bs = -Infinity;
  for (const c of cands) {
    if (c.quality.violations.length) continue;
    const s = c.quality.total + bonus(c);
    if (s > bs + 1e-9) {
      bs = s;
      best = c;
    }
  }
  return best;
}

/**
 * 자동 배치(개선): 후보 중 위반 없는 가장 좋은 배치. 모든 후보가 넣지 못하면 기존 엔진의 결과(넘침 보고)를 돌려준다.
 * 반환 widgets는 읽는 순서로 정렬돼 이후 국소 편집·재배치가 같은 순서를 쓴다.
 */
export function smartLayout(widgets: WidgetInstance[], mode: LayoutMode, area: LayoutArea, o: GenOpts = {}): { widgets: WidgetInstance[]; layout: LayoutResult; candidate: string } {
  const cands = generateCandidates(widgets, mode, area, o);
  // 기존 엔진의 결과(auto-order)를 기준으로, 뚜렷하게 나을 때만 다른 후보로 바꾼다 — 점수 차이가 미미한 변화는 개선이 아니다
  const baseId = 'auto-order';
  const base = cands.find((c) => c.id === baseId && !c.quality.violations.length);
  const best = pick(cands, (c) => (c === base ? MARGIN : 0));
  if (best) return { widgets: best.widgets, layout: best.layout, candidate: best.id };
  const fb = computeLayout(semanticOrder(widgets), mode, area, { prev: o.prev, keepSizes: o.keepSizes, allowGrow: o.allowGrow });
  return { widgets: semanticOrder(widgets), layout: fb, candidate: 'fallback' };
}

// ── Smart Placement: 위치 의도를 보존하며 새 위젯 넣기 ─────────────────

export const INTENT_LABELS: { kind: Intent['kind']; label: string }[] = [
  { kind: 'auto', label: '자동' },
  { kind: 'top', label: '위' },
  { kind: 'middle', label: '가운데' },
  { kind: 'bottom', label: '아래' },
  { kind: 'left', label: '왼쪽' },
  { kind: 'right', label: '오른쪽' },
];

export interface Placement {
  widgets: WidgetInstance[];
  layout: LayoutResult;
  /** 기존 위젯을 움직이지 않고 한 칸만 나눠 넣었는가 */
  local: boolean;
  quality: Quality;
}

function orderFor(widgets: WidgetInstance[], incoming: WidgetInstance, intent: Intent): WidgetInstance[][] {
  const ins = (i: number) => [...widgets.slice(0, i), incoming, ...widgets.slice(i)];
  const nat = insertionIndex(widgets, incoming);
  switch (intent.kind) {
    case 'top':
    case 'left':
      return [ins(0)];
    case 'bottom':
    case 'right':
      return [ins(widgets.length)];
    case 'middle':
      return [ins(Math.floor(widgets.length / 2)), ins(nat)];
    case 'before':
    case 'after':
    case 'near': {
      const t = widgets.findIndex((w) => w.id === intent.target);
      if (t < 0) return [ins(nat)];
      return intent.kind === 'before' ? [ins(t)] : intent.kind === 'after' ? [ins(t + 1)] : [ins(t + 1), ins(t)];
    }
    default:
      return [ins(nat)];
  }
}

/**
 * 새 위젯 넣기. 후보:
 *  (1) 기존 위젯 한 칸을 나누는 국소 삽입 — 다른 위젯은 그대로
 *  (2) 의도한 순서 자리에 넣고 현재 크기를 최대한 유지하며 다시 배치
 *  (3) 위·아래·왼쪽·오른쪽 의도면 그 쪽 띠에 새 위젯을 두는 배치
 * 위반 없는 후보 중 (의도 충족 · 품질 · 기존 배치 보존)이 가장 좋은 것을 고른다. 공간이 없으면 null.
 */
export function placeWithIntent(c: EditContext, incoming: WidgetInstance, intent: Intent = { kind: 'auto' }): Placement | null {
  const intents = intent.kind === 'auto' ? undefined : { [incoming.id]: intent };
  const prev = c.layout;
  const all = [...c.widgets, incoming];
  const cands: { widgets: WidgetInstance[]; layout: LayoutResult; local: boolean }[] = [];
  for (const compact of [false, true]) for (const op of insertOptions(c, incoming, compact)) cands.push({ widgets: byReading(all, op.layout.items), layout: op.layout, local: true });
  const lo = { prev, keepSizes: true, allowGrow: false } as const;
  for (const order of orderFor(c.widgets, incoming, intent)) cands.push({ widgets: order, layout: computeLayout(order, c.mode, c.area, lo), local: false });
  const rest = byReading(c.widgets, prev.items);
  if (intent.kind === 'top') cands.push({ widgets: [incoming, ...rest], layout: bandLayout([[incoming], rest], 'col', c.mode, c.area, lo)!, local: false });
  if (intent.kind === 'bottom') cands.push({ widgets: [...rest, incoming], layout: bandLayout([rest, [incoming]], 'col', c.mode, c.area, lo)!, local: false });
  if (intent.kind === 'left') cands.push({ widgets: [incoming, ...rest], layout: bandLayout([[incoming], rest], 'row', c.mode, c.area, lo)!, local: false });
  if (intent.kind === 'right') cands.push({ widgets: [...rest, incoming], layout: bandLayout([rest, [incoming]], 'row', c.mode, c.area, lo)!, local: false });

  let best: Placement | null = null;
  let bs = -Infinity;
  for (const k of cands) {
    if (!k.layout) continue;
    const q = evaluate({ items: k.layout.items, widgets: all, area: c.area, grid: k.layout.grid, prev: prev.items, intents, overflow: k.layout.overflow });
    if (q.violations.length) continue;
    // 넣은 뒤에도 사용자가 만든 배치를 크게 흔들지 않도록 보존·국소 삽입에 가산점
    const s = q.total + 0.25 * (q.scores.preservation ?? 1) + (k.local ? 0.03 : 0) + (q.scores.intent !== null ? 0.35 * q.scores.intent : 0);
    if (s > bs + 1e-9) {
      bs = s;
      best = { widgets: byReading(all, k.layout.items), layout: k.layout, local: k.local, quality: q };
    }
  }
  return best;
}

// ── Layout Recommendations: 같은 위젯, 실제로 다른 배치 6가지 ──────────────

export type RecommendationId = 'metrics' | 'balanced' | 'analysis' | 'detail' | 'executive' | 'bento';

export const RECOMMENDATIONS: { id: RecommendationId; label: string; description: string }[] = [
  { id: 'metrics', label: '핵심 지표 강조', description: '지표를 맨 위에 크게, 나머지는 아래에서 받쳐 줍니다' },
  { id: 'balanced', label: '균형', description: '위젯 크기 차이를 줄여 고르게 나눕니다' },
  { id: 'analysis', label: '분석 중심', description: '추세·비교 그래프를 넓은 왼쪽 영역에, 지표는 오른쪽 열에' },
  { id: 'detail', label: '상세 정보 중심', description: '표·목록 같은 상세 정보에 큰 면적을 줍니다' },
  { id: 'executive', label: '경영진 보고', description: '지표 한 줄 → 대표 추세 크게 → 세부' },
  { id: 'bento', label: '비대칭 Bento', description: '대표 위젯 하나를 크게, 나머지를 크기가 다른 칸으로' },
];

const kindIs = (w: WidgetInstance, ...k: string[]) => k.includes(semanticOf(w).kind);

export interface Recommendation extends Candidate {
  label: string;
  description: string;
  /** 다른 추천과 배치가 같아 따로 보여 줄 의미가 없는가 */
  duplicateOf?: RecommendationId;
}

export function recommendLayouts(input: WidgetInstance[], mode: LayoutMode, area: LayoutArea): Recommendation[] {
  // 추천은 직접 조절한 크기(span)를 풀고 계산한다 — 적용 후 다시 계산해도 같은 배치가 나오도록
  const widgets = input.map((w) => (w.placement?.span ? { ...w, placement: { ...w.placement, span: null } } : w));
  const free = widgets.filter((w) => !w.placement?.pin);
  const pinned = free.length !== widgets.length;
  const [z0, z1, z2] = zones(widgets);
  const make = (id: RecommendationId): LayoutResult | null => {
    switch (id) {
      case 'metrics': {
        const opts: LayoutOptions = { weightOf: (w) => (kindIs(w, 'metric', 'target') ? 2.6 : 0.75) };
        return (!pinned && bandLayout([z0, [...z1, ...z2]], 'col', mode, area, opts)) || computeLayout(semanticOrder(widgets), mode, area, opts);
      }
      case 'balanced': {
        const opts: LayoutOptions = { weightOf: (w) => 1 / Math.pow(LAYOUT_META[w.type].weight * (w.importance === 3 ? 1.6 : 1), 0.75) };
        return computeLayout(semanticOrder(widgets), mode, area, opts);
      }
      case 'analysis': {
        const analysis = widgets.filter((w) => kindIs(w, 'trend', 'comparison', 'change', 'correlation', 'pattern'));
        const side = semanticOrder(widgets.filter((w) => !analysis.includes(w)));
        const opts: LayoutOptions = { weightOf: (w) => (analysis.includes(w) ? 2.2 : 0.7) };
        return (!pinned && analysis.length && side.length && bandLayout([semanticOrder(analysis), side], 'row', mode, area, opts)) || computeLayout([...analysis, ...side], mode, area, opts);
      }
      case 'detail': {
        const opts: LayoutOptions = { weightOf: (w) => (kindIs(w, 'detail', 'note') ? 2.6 : kindIs(w, 'metric') ? 0.8 : 0.85) };
        return (!pinned && bandLayout([[...z0, ...z1], z2], 'col', mode, area, opts)) || computeLayout(semanticOrder(widgets), mode, area, opts);
      }
      case 'executive':
        return (!pinned && presetLayout(widgets, 'executive', area, mode).layout) || computeLayout(semanticOrder(widgets), 'hero', area);
      case 'bento':
        return (!pinned && presetLayout(widgets, 'bento', area, mode).layout) || computeLayout(autoOrder(widgets), 'hero', area);
    }
  };
  const out: Recommendation[] = [];
  for (const r of RECOMMENDATIONS) {
    const layout = make(r.id);
    if (!layout) continue;
    const ws = byReading(widgets, layout.items);
    const quality = evaluate({ items: layout.items, widgets: ws, area, grid: layout.grid, overflow: layout.overflow });
    if (quality.violations.length) continue;
    const key = (l: LayoutResult) => [...l.items].sort((a, b) => a.widgetId.localeCompare(b.widgetId)).map((i) => `${i.widgetId}:${i.x},${i.y},${i.w},${i.h}`).join('|');
    const dup = out.find((o) => key(o.layout) === key(layout));
    out.push({ id: r.id, label: r.label, description: r.description, widgets: ws, layout, quality, duplicateOf: dup?.id as RecommendationId | undefined });
  }
  return out;
}
