// Semantic Widget Engine — 위젯이 '무엇을 말하는가'와 '어디에 놓이기 좋은가'.
// 시각 디자인(variant·재질)과 독립적인 순수 데이터. 배치 후보 생성·평가와 디자인 검사가 함께 쓴다.
// 규칙은 기본 성향일 뿐 강제하지 않는다: 사용자가 정한 순서·위치 의도·고정이 항상 우선한다.
import type { WidgetInstance, WidgetType } from '@/shared-types';
import { LAYOUT_META } from '@/widgets/meta';

/** 정보 유형 */
export type InfoKind = 'metric' | 'trend' | 'comparison' | 'composition' | 'target' | 'change' | 'correlation' | 'pattern' | 'detail' | 'note' | 'utility';
/** 권장 배치 영역: 0 위(요약) · 1 가운데(분석) · 2 아래(상세·보조) */
export type Zone = 0 | 1 | 2;

export interface Semantic {
  kind: InfoKind;
  zone: Zone;
  /** 시각적 강조 수준 1~3 (3이면 크게·눈에 띄게 둘 만한 정보) */
  emphasis: 1 | 2 | 3;
  /** 정보 밀도 1~3 (3이면 읽을 거리가 많아 큰 면적이 필요) */
  density: 1 | 2 | 3;
}

const S = (kind: InfoKind, zone: Zone, emphasis: 1 | 2 | 3, density: 1 | 2 | 3): Semantic => ({ kind, zone, emphasis, density });

export const SEMANTICS: Record<WidgetType, Semantic> = {
  kpi: S('metric', 0, 3, 1),
  kpigroup: S('metric', 0, 3, 2),
  status: S('metric', 0, 2, 2),
  progress: S('target', 0, 2, 1),
  gauge: S('target', 0, 2, 1),
  area: S('trend', 1, 3, 2),
  line: S('trend', 1, 3, 2),
  combo: S('trend', 1, 3, 3),
  bar: S('comparison', 1, 2, 2),
  stacked: S('composition', 1, 2, 2),
  donut: S('composition', 1, 2, 1),
  treemap: S('composition', 1, 2, 2),
  waterfall: S('change', 1, 2, 2),
  bubble: S('correlation', 1, 2, 2),
  heatmap: S('pattern', 1, 2, 2),
  variance: S('target', 2, 2, 3),
  fintable: S('detail', 2, 2, 3),
  table: S('detail', 2, 1, 3),
  timeline: S('detail', 2, 1, 2),
  checklist: S('detail', 2, 1, 2),
  calendar: S('detail', 2, 1, 2),
  insight: S('note', 1, 2, 2),
  text: S('note', 2, 1, 1),
  clock: S('utility', 0, 1, 1),
  image: S('utility', 2, 1, 1),
  object3d: S('target', 1, 3, 1),
};

export function semanticOf(w: WidgetInstance): Semantic {
  return SEMANTICS[w.type];
}

/** 중요도: 사용자가 정한 중요도(1~3)를 기본으로, 정보의 강조 수준을 약하게 섞는다 */
export function weightOfImportance(w: WidgetInstance): number {
  return w.importance + (semanticOf(w).emphasis - 2) * 0.25;
}

/**
 * 관련 위젯: 같은 데이터 소스에 연결됐거나(가장 강함), 같은 정보 유형이거나, 제목이 같은 핵심어를 공유한다.
 * 반환값 0~1 (1이면 붙어 있는 게 좋다)
 */
export function relatedness(a: WidgetInstance, b: WidgetInstance): number {
  if (a.binding?.sourceId && a.binding.sourceId === b.binding?.sourceId) return 1;
  const words = (t: string) => new Set(t.split(/[\s·/,()]+/).filter((x) => x.length >= 2));
  const wa = words(a.title);
  let shared = 0;
  words(b.title).forEach((x) => wa.has(x) && shared++);
  if (shared) return 0.6;
  const ka = semanticOf(a).kind;
  const kb = semanticOf(b).kind;
  if (ka === kb && ka !== 'metric') return 0.35;
  return 0;
}

/** 권장 크기(px): 편안한 크기, 최소 크기, 권장 비율 — LAYOUT_META를 의미 관점에서 다시 노출 */
export function sizeAdvice(t: WidgetType) {
  const m = LAYOUT_META[t];
  return { min: m.floor, recommended: m.comfort, aspect: m.aspect };
}

/** 의미 순서: 영역(위→아래) → 강조 → 중요도, 관련 위젯은 가까이. 안정 정렬 */
export function semanticOrder<T extends WidgetInstance>(widgets: T[]): T[] {
  const base = widgets
    .map((w, i) => ({ w, i }))
    .sort((a, b) => semanticOf(a.w).zone - semanticOf(b.w).zone || weightOfImportance(b.w) - weightOfImportance(a.w) || LAYOUT_META[b.w.type].priority - LAYOUT_META[a.w.type].priority || a.i - b.i)
    .map((x) => x.w);
  // 관련 위젯 묶기: 같은 영역 안에서 가장 관련 깊은 위젯을 바로 뒤로 당긴다
  const out: T[] = [];
  const left = [...base];
  while (left.length) {
    const cur = left.shift()!;
    out.push(cur);
    let bi = -1;
    let bs = 0.5;
    left.forEach((w, i) => {
      if (semanticOf(w).zone !== semanticOf(cur).zone) return;
      const r = relatedness(cur, w);
      if (r > bs) {
        bs = r;
        bi = i;
      }
    });
    if (bi > 0) left.unshift(left.splice(bi, 1)[0]);
  }
  return out;
}
