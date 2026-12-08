// Layout Presets — 정보의 배치와 위계를 정하는 틀. 색·재질·글꼴(테마)과는 독립적이다.
// 사용자가 고른 위젯만 배치한다 (위젯을 추가하지 않는다). 결정적이고 겹치지 않으며,
// 위젯의 최소 가독 크기를 지키지 못하면 적용하지 않는다(축소·잘라냄 없음).
import type { LayoutItem, LayoutResult, WidgetInstance, WidgetType } from '@/shared-types';
import { LAYOUT_META } from '@/widgets/meta';
import { gridFor, validateLayout, type LayoutArea } from './index';

export type PresetId = 'executive' | 'financial' | 'editorial' | 'bento';

export const LAYOUT_PRESETS: { id: PresetId; label: string; purpose: string; description: string }[] = [
  { id: 'executive', label: 'Executive Summary', purpose: '경영진 보고', description: '핵심 지표 한 줄 → 주요 추세 크게 → 세부' },
  { id: 'financial', label: 'Financial Intelligence', purpose: '재무 분석', description: '왼쪽 추세·비교 분석, 오른쪽 지표 열' },
  { id: 'editorial', label: 'Editorial Report', purpose: '공식 보고서', description: '대표 지표와 해설을 왼쪽에, 근거 그래프를 오른쪽에' },
  { id: 'bento', label: 'Expressive Bento', purpose: '성과·프로젝트', description: '대표 위젯을 크게, 나머지를 크기가 다른 칸으로' },
];

/** 정보 역할: 배치 위치를 정한다 */
type Role = 'metric' | 'trend' | 'part' | 'detail' | 'note';
const ROLE: Record<WidgetType, Role> = {
  kpi: 'metric',
  kpigroup: 'trend',
  fintable: 'detail',
  bubble: 'part',
  gauge: 'part',
  progress: 'metric',
  area: 'trend',
  line: 'trend',
  bar: 'trend',
  stacked: 'trend',
  donut: 'part',
  heatmap: 'part',
  table: 'detail',
  variance: 'detail',
  waterfall: 'trend',
  combo: 'trend',
  treemap: 'part',
  status: 'metric',
  timeline: 'detail',
  checklist: 'detail',
  calendar: 'detail',
  text: 'note',
  insight: 'note',
  clock: 'note',
  image: 'note',
  object3d: 'part',
};
export const roleOf = (t: WidgetType) => ROLE[t];

/** 분할 트리: 가로(row)·세로(col)로 나누고, 각 칸은 비중(weight)을 가진다 */
type Node = { dir: 'row' | 'col'; parts: { weight: number; child: Node | string }[] };

const rank = (w: WidgetInstance) => w.importance * 100 + LAYOUT_META[w.type].priority;
const byRank = (a: WidgetInstance, b: WidgetInstance) => rank(b) - rank(a);

/** 여러 위젯을 한 줄(또는 여러 줄)에 나눠 담는다 */
function pack(ws: WidgetInstance[], dir: 'row' | 'col', perLine: number, weight = (w: WidgetInstance) => LAYOUT_META[w.type].weight): Node | string | null {
  if (!ws.length) return null;
  if (ws.length === 1) return ws[0].id;
  if (ws.length <= perLine) return { dir, parts: ws.map((w) => ({ weight: weight(w), child: w.id })) };
  const lines: WidgetInstance[][] = [];
  const n = Math.ceil(ws.length / perLine);
  const per = Math.ceil(ws.length / n);
  for (let i = 0; i < ws.length; i += per) lines.push(ws.slice(i, i + per));
  const cross = dir === 'row' ? 'col' : 'row';
  return { dir: cross, parts: lines.map((l) => ({ weight: 1, child: pack(l, dir, perLine, weight)! })) };
}

function band(parts: { weight: number; child: Node | string | null }[], dir: 'row' | 'col'): Node | string | null {
  const ok = parts.filter((p): p is { weight: number; child: Node | string } => p.child !== null);
  if (!ok.length) return null;
  if (ok.length === 1) return ok[0].child;
  return { dir, parts: ok };
}

/** 후보 틀(앞에서부터 시도). 위젯 구성이 달라도 같은 성격의 배치를 찾도록 여러 변형을 둔다 */
function buildTrees(id: PresetId, widgets: WidgetInstance[]): (Node | string | null)[] {
  const by = (r: Role) => widgets.filter((w) => ROLE[w.type] === r).sort(byRank);
  const metrics = by('metric');
  const trends = by('trend');
  const parts = by('part');
  const details = by('detail');
  const notes = by('note');

  if (id === 'executive') {
    // ① 핵심 지표 한 줄(최대 5) ② 가장 중요한 추세를 넓게 + 구성비·해설 ③ 나머지
    const [hero, ...moreTrends] = trends;
    const side = [...parts.slice(0, 1), ...notes.filter((n) => n.type === 'insight').slice(0, 1)];
    const rest = [...moreTrends, ...parts.slice(1), ...details, ...notes.filter((n) => !side.includes(n))];
    const heroBand = band(
      [
        { weight: 2.1, child: hero ? hero.id : null },
        { weight: 1, child: pack(side, 'col', 2) },
      ],
      'row',
    );
    const top = pack(metrics, 'row', 5);
    return [band(
      [
        { weight: metrics.length > 5 ? 1.7 : 1, child: top },
        { weight: 1.7, child: heroBand ?? pack(rest.splice(0, 2), 'row', 2) },
        { weight: 1.35, child: pack(rest, 'row', 4) },
      ],
      'col',
    )];
  }

  if (id === 'financial') {
    // 왼쪽 넓은 분석 영역(추세 → 비교표), 오른쪽 지표·구성비 열
    const left = band(
      [
        { weight: 1.4, child: pack(trends, 'row', 2) },
        { weight: 1, child: pack([...details, ...notes.filter((n) => n.type !== 'clock' && n.type !== 'image')], 'row', 2) },
      ],
      'col',
    );
    const rightItems = [...metrics, ...parts, ...notes.filter((n) => n.type === 'clock' || n.type === 'image')];
    const right = pack(rightItems, 'col', 4);
    return [band(
      [
        { weight: 2.2, child: left },
        { weight: rightItems.length > 4 ? 1.6 : 1, child: right },
      ],
      'row',
    )];
  }

  if (id === 'editorial') {
    // 왼쪽: 대표 지표 + 해설(인사이트·메모) / 오른쪽: 근거 그래프 → 상세
    const [lead, ...otherMetrics] = metrics;
    const narrative = notes;
    const leftCol = band(
      [
        { weight: 1.2, child: lead ? lead.id : null },
        { weight: 1, child: pack(narrative, 'col', 2) },
      ],
      'col',
    );
    const right = band(
      [
        { weight: 0.75, child: pack(otherMetrics, 'row', 4) },
        { weight: 1.5, child: pack([...trends, ...parts], 'row', 2) },
        { weight: 1.1, child: pack(details, 'row', 2) },
      ],
      'col',
    );
    // 변형: 해설이 없거나 공간이 모자라면 대표 지표를 맨 위 왼쪽에 크게 두는 단 구성
    const stacked = band(
      [
        { weight: 1, child: band([{ weight: 1.6, child: lead ? lead.id : null }, { weight: 2, child: pack([...otherMetrics, ...narrative], 'row', 3) }], 'row') },
        { weight: 1.5, child: pack([...trends, ...parts], 'row', 3) },
        { weight: 1.1, child: pack(details, 'row', 2) },
      ],
      'col',
    );
    return [
      band(
        [
          { weight: 1, child: leftCol },
          { weight: 2.3, child: right },
        ],
        'row',
      ),
      stacked,
    ];
  }

  // bento: 대표 위젯을 크게, 나머지를 크기가 다른 칸으로
  const all = [...widgets].sort(byRank);
  const heroW = trends[0] ?? all[0];
  const rest = all.filter((w) => w !== heroW);
  const smalls = rest.filter((w) => ROLE[w.type] === 'metric' || w.type === 'clock' || w.type === 'image');
  const bigs = rest.filter((w) => !smalls.includes(w));
  const right = band(
    [
      { weight: 1, child: pack(smalls.slice(0, 4), 'row', 2) },
      { weight: 1.3, child: pack(bigs.slice(0, 2), 'row', 2) },
    ],
    'col',
  );
  const bottom = pack([...smalls.slice(4), ...bigs.slice(2)], 'row', 4);
  // 변형: 대표 + 작은 위젯 묶음을 위에, 큰 위젯은 아래 줄로
  const alt = band(
    [
      { weight: 1.5, child: band([{ weight: 1.6, child: heroW?.id ?? null }, { weight: 1, child: pack(smalls, 'row', 2) }], 'row') },
      { weight: 1, child: pack(bigs, 'row', 4) },
    ],
    'col',
  );
  return [band(
    [
      {
        weight: 2.2,
        child: band(
          [
            { weight: 1.35, child: heroW?.id ?? null },
            { weight: 1, child: right },
          ],
          'row',
        ),
      },
      { weight: 1, child: bottom },
    ],
    'col',
  ), alt];
}

/** 정수 칸 배분: 비중에 비례, 각 칸은 최소 mins[i] (최대 나머지 방식) */
function allocate(total: number, weights: number[], mins: number[]): number[] | null {
  const need = mins.reduce((a, b) => a + b, 0);
  if (need > total) return null;
  const sumW = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (w / sumW) * total);
  const out = raw.map((r, i) => Math.max(mins[i], Math.floor(r)));
  let left = total - out.reduce((a, b) => a + b, 0);
  // 넘치면 여유 있는 칸에서 줄이고, 모자라면 나머지가 큰 칸부터 채운다
  const order = raw.map((r, i) => ({ i, rem: r - Math.floor(r) })).sort((a, b) => b.rem - a.rem);
  for (let k = 0; left < 0 && k < 1000; k++) {
    const j = out.map((v, i) => ({ i, slack: v - mins[i] })).sort((a, b) => b.slack - a.slack)[0];
    if (j.slack <= 0) return null;
    out[j.i]--;
    left++;
  }
  for (let k = 0; left > 0; k++, left--) out[order[k % order.length].i]++;
  return out;
}

export interface PresetResult {
  layout: LayoutResult | null;
  /** 적용할 수 없는 이유 (위젯이 너무 많음 등) */
  reason?: string;
}

/** 위젯 하나가 최소 가독 크기를 지키려면 필요한 칸 수 */
function minCells(w: WidgetInstance, cell: { w: number; h: number; gap: number }) {
  const f = LAYOUT_META[w.type].floor;
  return { w: Math.max(1, Math.ceil((f.w + cell.gap) / (cell.w + cell.gap))), h: Math.max(1, Math.ceil((f.h + cell.gap) / (cell.h + cell.gap))) };
}

export function presetLayout(widgets: WidgetInstance[], id: PresetId, area: LayoutArea, mode: LayoutResult['mode']): PresetResult {
  const grid = gridFor(area);
  const empty: LayoutResult = { mode, items: [], overflow: [], usedFallback: false, grid: { ...grid, baseRows: grid.rows }, ignoredPins: [] };
  if (!widgets.length) return { layout: empty };
  const cell = { w: (area.width - area.gap * (grid.cols - 1)) / grid.cols, h: (area.height - area.gap * (grid.rows - 1)) / grid.rows, gap: area.gap };
  const byId = new Map(widgets.map((w) => [w.id, w]));
  const trees = buildTrees(id, widgets).filter((t): t is Node | string => t !== null);
  if (!trees.length) return { layout: empty };

  // 각 노드가 필요로 하는 최소 칸 (자식들의 합/최대)
  const need = (n: Node | string): { w: number; h: number } => {
    if (typeof n === 'string') return minCells(byId.get(n)!, cell);
    const cs = n.parts.map((p) => need(p.child));
    return n.dir === 'row' ? { w: cs.reduce((a, c) => a + c.w, 0), h: Math.max(...cs.map((c) => c.h)) } : { w: Math.max(...cs.map((c) => c.w)), h: cs.reduce((a, c) => a + c.h, 0) };
  };
  let items: LayoutItem[] = [];
  const place = (n: Node | string, x: number, y: number, w: number, h: number): string | null => {
    if (typeof n === 'string') {
      const m = minCells(byId.get(n)!, cell);
      if (w < m.w || h < m.h) return n;
      items.push({ widgetId: n, x, y, w, h });
      return null;
    }
    const along = n.dir === 'row' ? w : h;
    const mins = n.parts.map((p) => (n.dir === 'row' ? need(p.child).w : need(p.child).h));
    const sizes = allocate(along, n.parts.map((p) => p.weight), mins);
    if (!sizes) return n.parts.map((p) => (typeof p.child === 'string' ? p.child : '')).find(Boolean) || 'group';
    let off = 0;
    for (let i = 0; i < n.parts.length; i++) {
      const bad = n.dir === 'row' ? place(n.parts[i].child, x + off, y, sizes[i], h) : place(n.parts[i].child, x, y + off, w, sizes[i]);
      if (bad) return bad;
      off += sizes[i];
    }
    return null;
  };
  for (const tree of trees) {
    items = [];
    const bad = place(tree, 0, 0, grid.cols, grid.rows);
    if (!bad && items.length === widgets.length && !validateLayout(items, grid).length) return { layout: { ...empty, items } };
  }
  return { layout: null, reason: '이 틀에서는 위젯을 읽을 수 있는 크기로 모두 배치할 수 없습니다. 위젯을 줄이거나 다른 틀·캔버스 크기를 고르세요.' };
}
