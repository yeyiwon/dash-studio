// Visual Intelligence — 데이터의 구조를 보고 맞는 시각화를 추천한다 (유료 AI 없이 규칙으로).
// 추천은 이유와 함께 제시만 하고, 바꾸는 것은 사용자가 고른다. 데이터가 부족하면 추천하지 않으며 값을 지어내지 않는다.
import type { CurrencyUnit, DataBinding, DataColumn, DataSource, WidgetType } from '@/shared-types';
import { BINDABLE } from './index';

export interface VisualRec {
  type: WidgetType;
  reason: string;
  /** 높을수록 잘 맞는다 */
  score: number;
}

export interface DataProfile {
  rows: number;
  x: DataColumn | null;
  ys: DataColumn[];
  /** 가로축이 시간 순서(날짜 열이거나 월·분기·주 같은 라벨) */
  temporal: boolean;
  categories: number;
  hasNegative: boolean;
  /** 목표·예산·계획 성격의 값 열 */
  target: DataColumn | null;
}

const TARGET = /목표|예산|계획|target|budget|plan|goal/i;
const TIME_LABEL = /^(\d{1,2}\s?월|\d{4}[-./]\d{1,2}|q[1-4]|\d분기|\d{1,2}\s?주|w\d+|월|화|수|목|금|토|일|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;

export function profile(src: DataSource, b?: DataBinding | null): DataProfile {
  const col = (k?: string | null) => src.columns.find((c) => c.key === k) ?? null;
  const numeric = src.columns.filter((c) => c.type !== 'text' && c.type !== 'date');
  const x = b ? col(b.x) : src.columns.find((c) => c.type === 'date' || c.type === 'text') ?? null;
  const ys = b ? b.y.map(col).filter((c): c is DataColumn => !!c) : numeric;
  const xi = x ? src.columns.indexOf(x) : -1;
  const labels = xi >= 0 ? src.rows.map((r) => String(r[xi] ?? '')) : [];
  const temporal = !!x && (x.type === 'date' || (labels.length > 0 && labels.filter((l) => TIME_LABEL.test(l.trim())).length >= labels.length * 0.7));
  const yi = ys.map((c) => src.columns.indexOf(c));
  const hasNegative = src.rows.some((r) => yi.some((i) => typeof r[i] === 'number' && (r[i] as number) < 0));
  return { rows: src.rows.length, x, ys, temporal, categories: new Set(labels).size, hasNegative, target: [...ys, ...numeric].find((c) => TARGET.test(c.name)) ?? null };
}

export function recommendVisuals(src: DataSource, b?: DataBinding | null): { recs: VisualRec[]; reason?: string } {
  const p = profile(src, b);
  if (!p.rows) return { recs: [], reason: '데이터에 행이 없어 추천할 수 없습니다.' };
  if (!p.ys.length) return { recs: [], reason: '숫자 열이 없어 그래프를 추천할 수 없습니다. 표로 보여 주는 것이 맞습니다.' };
  const out: VisualRec[] = [];
  const add = (type: WidgetType, score: number, reason: string) => {
    const hit = out.find((o) => o.type === type);
    if (hit) {
      if (score > hit.score) Object.assign(hit, { score, reason });
    } else out.push({ type, score, reason });
  };
  const actual = p.ys.find((c) => c !== p.target);

  // 단일 수치
  if (!p.x || p.rows === 1) add('kpi', 0.95, '값 하나를 보여 주는 데이터 — 핵심 수치로 크게');
  // 목표 대비 실적
  if (p.target && actual) {
    add(p.x && p.rows > 1 ? 'variance' : 'gauge', 0.9, `‘${actual.name}’과 ‘${p.target.name}’ — 목표 대비 실적 비교`);
    add('progress', 0.6, '목표 대비 달성률을 한눈에');
  }
  if (p.x && p.rows >= 2) {
    if (p.temporal) {
      add('line', p.rows >= 3 ? 0.9 : 0.6, `‘${p.x.name}’이 시간 순서 — 추이를 선으로`);
      add('area', p.rows >= 3 ? 0.82 : 0.55, '시간에 따른 누적 크기를 면으로');
      if (p.ys.length >= 2) add('combo', 0.7, '단위가 다른 두 값(막대 + 선)을 함께');
      if (p.hasNegative) add('waterfall', 0.78, '증가·감소가 섞인 값 — 증감 원인을 단계별로');
    } else {
      add('bar', 0.85, `‘${p.x.name}’ 항목 ${p.categories}개 비교 · 순위`);
      if (!p.hasNegative && p.ys.length === 1 && p.categories <= 7) add('donut', 0.8, `전체 중 각 항목의 비중 (항목 ${p.categories}개)`);
      if (!p.hasNegative && p.ys.length === 1 && p.categories > 7) add('treemap', 0.78, `항목이 ${p.categories}개로 많아 면적으로 비중 비교`);
      if (p.hasNegative) add('waterfall', 0.75, '플러스·마이너스 항목 — 증감 원인을 단계별로');
      if (p.ys.length >= 2 && !p.target) add('stacked', 0.72, '여러 값의 구성을 항목별로 쌓아서');
    }
    if (p.ys.length >= 3 && p.categories >= 3) add('heatmap', 0.66, '항목 × 여러 값 — 반복 패턴을 색으로');
  }
  if (p.rows > 12 || src.columns.length >= 4) add('table', 0.62, '정확한 수치를 그대로 읽어야 할 때 — 표');
  else add('table', 0.4, '정확한 수치를 그대로');
  return { recs: out.filter((r) => BINDABLE.includes(r.type)).sort((a, b) => b.score - a.score) };
}

// ── 데이터 → 위젯 구성 제안 ─────────────────────────────────────────
// 표 하나를 보고 '핵심 수치 + 대표 그래프 + (목표가 있으면) 목표 대비' 구성을 제안한다.
// 연결(binding)까지 정해서 돌려주므로, 추가하면 위젯 값은 모두 이 표에서 계산된다 — 값을 지어내지 않는다.

export interface WidgetSuggestion {
  type: WidgetType;
  title: string;
  /** 값 크기에 맞는 통화 단위 (120원을 0.0억으로 보이지 않게) */
  currencyUnit: CurrencyUnit;
  reason: string;
  binding: DataBinding;
  /** 처음부터 선택해 둘 제안 */
  selected: boolean;
}

/** 추천에서 고를 수 있는 종류(사용자가 바꿀 수 있는 목록) */
export function suggestionTypes(src: DataSource): WidgetType[] {
  const { recs } = recommendVisuals(src);
  const types = recs.map((r) => r.type);
  for (const t of ['kpi', 'bar', 'line', 'table'] as WidgetType[]) if (!types.includes(t)) types.push(t);
  return types;
}

/** 이 종류의 위젯을 이 표에 연결하는 기본 방법 */
export function bindingFor(src: DataSource, type: WidgetType): DataBinding {
  const p = profile(src);
  const actual = p.ys.find((c) => c !== p.target) ?? p.ys[0];
  // 한 축에 함께 그리는 값은 같은 종류(금액끼리·개수끼리·비율끼리)만 — 단위가 다른 값이 바닥에 깔리지 않게
  const others = p.ys.filter((c) => c !== p.target && c !== actual && c.type === actual?.type);
  const target = p.target && p.target.type === actual?.type ? p.target : null;
  const x = p.x?.key ?? null;
  const ys = (...cs: (DataColumn | null | undefined)[]) => cs.filter((c): c is DataColumn => !!c).map((c) => c.key);
  switch (type) {
    case 'kpi':
      // 시간 순서면 마지막 값과 직전 값을, 항목 데이터면 전체 합계를 보여 준다
      return { sourceId: src.id, x: p.temporal ? x : null, y: ys(actual), agg: 'sum' };
    case 'variance':
    case 'progress':
      return { sourceId: src.id, x: type === 'variance' ? x : null, y: ys(actual, p.target), agg: 'sum' };
    case 'gauge': {
      const ti = p.target ? src.columns.indexOf(p.target) : -1;
      const tv = ti >= 0 ? src.rows.map((r) => r[ti]).filter((v): v is number => typeof v === 'number') : [];
      return { sourceId: src.id, x: null, y: ys(actual), agg: 'avg', target: tv.length ? tv.reduce((a, b) => a + b, 0) / tv.length : null };
    }
    case 'combo':
      // 막대 + 선: 두 번째 값은 단위가 달라도 된다(오른쪽 축)
      return { sourceId: src.id, x, y: ys(actual, p.ys.find((c) => c !== actual && c !== p.target) ?? p.target), agg: 'sum' };
    case 'line':
    case 'stacked':
    case 'heatmap':
      return { sourceId: src.id, x, y: ys(actual, ...others.slice(0, 2), type === 'line' ? target : null), agg: 'sum' };
    case 'table':
      return { sourceId: src.id, x, y: ys(...p.ys), agg: 'sum' };
    default:
      return { sourceId: src.id, x, y: ys(actual), agg: 'sum' };
  }
}

function titleFor(src: DataSource, type: WidgetType): string {
  const p = profile(src);
  const a = (p.ys.find((c) => c !== p.target) ?? p.ys[0])?.name ?? src.name;
  switch (type) {
    case 'kpi':
      return p.temporal ? a : `${a} 합계`;
    case 'line':
    case 'area':
      return `${a} 추이`;
    case 'variance':
    case 'progress':
    case 'gauge':
      return `${a} 목표 대비`;
    case 'donut':
    case 'treemap':
      return `${a} 구성`;
    case 'table':
      return src.name;
    case 'waterfall':
      return `${a} 증감`;
    default:
      return p.x ? `${p.x.name}별 ${a}` : a;
  }
}

/**
 * 연결한 값의 크기에 맞는 통화 단위. 가장 큰 값이 두 자리 이상 숫자로 읽히는 가장 큰 단위를 고른다
 * (12억 → 억, 5,000만 → 백만, 30만 → 천, 그보다 작으면 원).
 */
function maxAbs(src: DataSource, b: DataBinding) {
  const idx = b.y.map((k) => src.columns.findIndex((c) => c.key === k)).filter((i) => i >= 0);
  let max = 0;
  for (const r of src.rows) for (const i of idx) if (typeof r[i] === 'number') max = Math.max(max, Math.abs(r[i] as number));
  return max;
}
const DIV: Record<CurrencyUnit, number> = { won: 1, thousand: 1e3, million: 1e6, hundredMillion: 1e8 };

export function unitFor(src: DataSource, b: DataBinding): CurrencyUnit {
  const max = maxAbs(src, b);
  return max >= 1e9 ? 'hundredMillion' : max >= 1e7 ? 'million' : max >= 1e5 ? 'thousand' : 'won';
}

/**
 * 지금 단위를 그대로 쓸 수 있는가 — 가장 큰 값이 그 단위로 0.0x처럼 거의 0으로 보이면 쓸 수 없다.
 * 대시보드가 이미 쓰는 단위를 되도록 지키기 위해(단위가 섞이지 않게) 꼭 필요할 때만 바꾼다.
 */
export function unitReadable(src: DataSource, b: DataBinding, unit: CurrencyUnit): boolean {
  const max = maxAbs(src, b);
  return !max || max / DIV[unit] >= 0.05;
}

export function suggestionFor(src: DataSource, type: WidgetType, reason?: string): Omit<WidgetSuggestion, 'selected'> {
  const binding = bindingFor(src, type);
  return { type, title: titleFor(src, type), reason: reason ?? recommendVisuals(src).recs.find((r) => r.type === type)?.reason ?? '', binding, currencyUnit: unitFor(src, binding) };
}

export function suggestWidgets(src: DataSource): { items: WidgetSuggestion[]; reason?: string } {
  const { recs, reason } = recommendVisuals(src);
  if (!recs.length) return { items: [], reason };
  const p = profile(src);
  const out: WidgetSuggestion[] = [];
  const push = (type: WidgetType, selected: boolean, why?: string) => {
    if (out.some((o) => o.type === type && o.binding.x === bindingFor(src, type).x)) return;
    out.push({ ...suggestionFor(src, type, why), selected });
  };
  // 1) 핵심 수치
  if (p.x && p.rows > 1) push('kpi', true, p.temporal ? '마지막 값과 직전 대비 증감' : '전체 합계를 핵심 수치로');
  // 2) 대표 그래프 1~2개 (점수 순)
  const charts = recs.filter((r) => r.type !== 'kpi' && r.type !== 'table').slice(0, 4);
  charts.forEach((r, i) => push(r.type, i === 0 || (i === 1 && r.score >= 0.85 && r.type !== charts[0].type), r.reason));
  // 2-1) 다른 항목 열(지역·채널·부서 등)이 있으면 그 기준 비교 막대
  const actual = p.ys.find((c) => c !== p.target) ?? p.ys[0];
  const by = src.columns.find((c) => c.type === 'text' && c !== p.x && (() => {
    const i = src.columns.indexOf(c);
    const n = new Set(src.rows.map((r) => r[i])).size;
    return n >= 2 && n <= 12;
  })());
  if (by && actual && p.x && p.x !== by) {
    out.push({ type: 'bar', title: `${by.name}별 ${actual.name}`, reason: `‘${by.name}’ 항목끼리 ${actual.name} 비교`, binding: { sourceId: src.id, x: by.key, y: [actual.key], agg: 'sum' }, currencyUnit: unitFor(src, { sourceId: src.id, x: by.key, y: [actual.key], agg: 'sum' }), selected: true });
  }
  // 3) 표는 선택 사항
  push('table', false);
  // 단일 값 데이터면 kpi가 첫 추천
  if (!p.x || p.rows <= 1) push('kpi', true);
  return { items: out };
}
