// Visual Intelligence — 데이터의 구조를 보고 맞는 시각화를 추천한다 (유료 AI 없이 규칙으로).
// 추천은 이유와 함께 제시만 하고, 바꾸는 것은 사용자가 고른다. 데이터가 부족하면 추천하지 않으며 값을 지어내지 않는다.
import type { DataBinding, DataColumn, DataSource, WidgetType } from '@/shared-types';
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
