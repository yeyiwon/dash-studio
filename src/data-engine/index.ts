// Data Engine — 데이터 소스 해석·검증·집계와 위젯 연결. 모두 브라우저 안에서만 처리한다.
import Papa from 'papaparse';
import { unitDivisor } from '@/widgets/format';
import type { Aggregate, Cell, ColumnType, DataBinding, DataColumn, DataSource, SeriesPoint, ValueKind, WidgetInstance, WidgetType } from '@/shared-types';

export const COLUMN_TYPES: { id: ColumnType; label: string }[] = [
  { id: 'number', label: '숫자' },
  { id: 'currency', label: '통화' },
  { id: 'percent', label: '퍼센트' },
  { id: 'date', label: '날짜' },
  { id: 'text', label: '텍스트' },
];

export const AGGREGATES: { id: Aggregate; label: string }[] = [
  { id: 'none', label: '그대로' },
  { id: 'sum', label: '합계' },
  { id: 'avg', label: '평균' },
  { id: 'count', label: '개수' },
  { id: 'max', label: '최댓값' },
  { id: 'min', label: '최솟값' },
];

/** 데이터를 연결할 수 있는 위젯. 시계·메모·이미지·체크리스트 등은 각자의 데이터 구조를 유지한다 */
export const BINDABLE: WidgetType[] = ['treemap', 'waterfall', 'combo', 'variance', 'kpi', 'area', 'bar', 'line', 'stacked', 'heatmap', 'donut', 'gauge', 'progress', 'table'];
/** 여러 값 열(계열)을 쓰는 위젯 */
export const MULTI_Y: WidgetType[] = ['combo', 'line', 'stacked', 'heatmap', 'table'];

export const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;

// ── 값 해석 ──────────────────────────────────────────────
const pad = (n: number) => String(n).padStart(2, '0');
function toDate(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // Excel 날짜는 UTC 자정으로 들어온다 → 시간대와 무관하게 같은 날짜
    const utc = v.getUTCHours() === 0 && v.getUTCMinutes() === 0;
    return utc ? `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}` : `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  }
  if (typeof v !== 'string') return null;
  const m = v.trim().match(/^(\d{4})[-./년\s]+(\d{1,2})(?:[-./월\s]+(\d{1,2}))?\s*일?\.?$/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 1)];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return m[3] ? `${y}-${pad(mo)}-${pad(d)}` : `${y}-${pad(mo)}`;
}

function toNumber(v: unknown, type: ColumnType): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? (type === 'percent' && Math.abs(v) <= 1 && !Number.isInteger(v) ? v * 100 : v) : null;
  if (typeof v !== 'string') return null;
  let s = v.trim().replace(/[,\s]/g, '').replace(/^[₩$€¥£]/, '').replace(/원$/, '');
  let mul = 1;
  if (/억$/.test(s)) (mul = 1e8), (s = s.slice(0, -1));
  else if (/만$/.test(s)) (mul = 1e4), (s = s.slice(0, -1));
  if (/%$/.test(s)) s = s.slice(0, -1);
  if (/^\((.+)\)$/.test(s)) s = `-${s.slice(1, -1)}`; // 회계식 음수 (1,200)
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s) * mul;
  return Number.isFinite(n) ? n : null;
}

/** 원본 값 → 열 유형에 맞는 셀. 해석하지 못하면 문자열 그대로 두고 오류로 표시한다 */
export function parseCell(raw: unknown, type: ColumnType): Cell {
  if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) return null;
  if (type === 'text') return raw instanceof Date ? toDate(raw) : String(raw).trim();
  if (type === 'date') return toDate(raw) ?? String(raw).trim();
  const n = toNumber(raw, type);
  return n ?? String(raw).trim();
}

export type CellIssue = 'invalid' | 'missing' | null;
export function cellIssue(c: Cell, type: ColumnType): CellIssue {
  if (c === null || c === '') return 'missing';
  if (type === 'text') return null;
  if (type === 'date') return typeof c === 'string' && /^\d{4}-\d{2}(-\d{2})?$/.test(c) ? null : 'invalid';
  return typeof c === 'number' ? null : 'invalid';
}

export function sourceIssues(s: DataSource) {
  let invalid = 0;
  let missing = 0;
  const cells: { r: number; c: number; kind: 'invalid' | 'missing' }[] = [];
  s.rows.forEach((row, r) =>
    s.columns.forEach((col, c) => {
      const k = cellIssue(row[c] ?? null, col.type);
      if (k === 'invalid') invalid++;
      if (k === 'missing') missing++;
      if (k && cells.length < 200) cells.push({ r, c, kind: k });
    }),
  );
  return { invalid, missing, cells };
}

/** 열 값들을 보고 유형을 추정한다 (대부분이 해석되면 그 유형) */
export function detectType(values: unknown[]): ColumnType {
  const vs = values.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
  if (!vs.length) return 'text';
  const ratio = (f: (v: unknown) => boolean) => vs.filter(f).length / vs.length;
  if (ratio((v) => v instanceof Date || (typeof v === 'string' && toDate(v) !== null)) >= 0.9) return 'date';
  if (ratio((v) => typeof v === 'string' && /%\s*$/.test(v)) >= 0.6 && ratio((v) => toNumber(v, 'percent') !== null) >= 0.9) return 'percent';
  if (ratio((v) => typeof v === 'string' && /^[₩$]|원\s*$|억\s*$/.test(v.trim())) >= 0.6 && ratio((v) => toNumber(v, 'currency') !== null) >= 0.9) return 'currency';
  // 오타 몇 개는 숫자 열로 보고 오류로 안내한다
  if (ratio((v) => toNumber(v, 'number') !== null) >= 0.7) return 'number';
  return 'text';
}

// ── 가져오기 ─────────────────────────────────────────────
/** CSV/TSV 텍스트 → 2차원 배열. 구분자는 자동 감지(붙여넣은 표는 탭) */
/** 가져오기 한도: 브라우저가 멈추거나 저장 공간이 넘치지 않게 미리 거절한다 */
export const IMPORT_LIMITS = { bytes: 10 * 1024 * 1024, rows: 50_000, cols: 200, cellChars: 2000 };

/** 파일 크기 검사. 넘으면 이유를 담은 Error */
export function checkFileSize(size: number) {
  if (size > IMPORT_LIMITS.bytes) throw new Error(`파일이 ${(size / 1024 / 1024).toFixed(1)}MB로 너무 큽니다. ${IMPORT_LIMITS.bytes / 1024 / 1024}MB 이하로 나누거나 필요한 열만 남겨 주세요.`);
}

/**
 * 표 크기·셀 길이 검사. 행·열이 한도를 넘으면 거절하고, 아주 긴 셀은 잘라 낸다.
 * 셀 값은 언제나 문자열·숫자·날짜 값으로만 다룬다 — 수식(=…)은 실행하지 않고 글자 그대로 둔다.
 */
export function checkTable<T>(rows: T[][]): T[][] {
  if (rows.length > IMPORT_LIMITS.rows + 1) throw new Error(`행이 ${rows.length.toLocaleString()}개로 너무 많습니다. ${IMPORT_LIMITS.rows.toLocaleString()}행 이하로 줄여 주세요. 대시보드에는 요약한 표가 더 잘 맞습니다.`);
  const cols = rows.reduce((m, r) => Math.max(m, r.length), 0);
  if (cols > IMPORT_LIMITS.cols) throw new Error(`열이 ${cols}개로 너무 많습니다. ${IMPORT_LIMITS.cols}열 이하만 가져올 수 있습니다.`);
  return rows.map((r) => r.map((c) => (typeof c === 'string' && c.length > IMPORT_LIMITS.cellChars ? (c.slice(0, IMPORT_LIMITS.cellChars) as T) : c)));
}

export function parseDelimited(text: string): string[][] {
  const res = Papa.parse<string[]>(text.replace(/^﻿/, ''), { skipEmptyLines: 'greedy', delimiter: text.includes('\t') ? '\t' : '' });
  return res.data.map((r) => r.map((c) => (c ?? '').toString()));
}

export interface ImportPlan {
  header: boolean;
  include: boolean[];
  types: ColumnType[];
  names: string[];
}

export function planImport(raw: unknown[][], header = true): ImportPlan {
  const width = Math.max(0, ...raw.map((r) => r.length));
  const body = header ? raw.slice(1) : raw;
  const names = Array.from({ length: width }, (_, i) => (header ? String(raw[0]?.[i] ?? '').trim() : '') || `열 ${i + 1}`);
  // 숫자 열인데 이름이 금액을 뜻하면 통화로 제안 (미리보기에서 바꿀 수 있다)
  const MONEY = /매출|비용|금액|가격|원가|수익|이익|예산|지출|revenue|cost|price|sales|amount|budget/i;
  const types = Array.from({ length: width }, (_, i) => {
    const t = detectType(body.map((r) => r[i]));
    return t === 'number' && MONEY.test(names[i]) ? 'currency' : t;
  });
  return { header, include: names.map(() => true), types, names };
}

/** 계획대로 데이터 소스를 만든다. 열 key는 이름 기반이라 데이터를 교체해도 같은 이름이면 연결이 유지된다 */
export function buildSource(raw: unknown[][], plan: ImportPlan, name: string, id = newId('ds'), origin?: string): DataSource {
  const idx = plan.include.map((on, i) => (on ? i : -1)).filter((i) => i >= 0);
  const used = new Set<string>();
  const columns: DataColumn[] = idx.map((i) => {
    let key = plan.names[i].trim() || `col${i + 1}`;
    while (used.has(key)) key += '_';
    used.add(key);
    return { key, name: plan.names[i], type: plan.types[i] };
  });
  const body = (plan.header ? raw.slice(1) : raw).filter((r) => r.some((c) => c !== null && c !== undefined && String(c).trim() !== ''));
  const rows = body.map((r) => idx.map((i, k) => parseCell(r[i], columns[k].type)));
  return { id, name, columns, rows, updatedAt: Date.now(), origin };
}

export function emptySource(name = '새 데이터'): DataSource {
  return {
    id: newId('ds'),
    name,
    columns: [
      { key: '항목', name: '항목', type: 'text' },
      { key: '값', name: '값', type: 'number' },
    ],
    rows: [
      ['A', 10],
      ['B', 20],
      ['C', 15],
    ],
    updatedAt: Date.now(),
  };
}

/** 열 유형을 바꾸면 값을 새 유형으로 다시 해석한다 */
export function retypeColumn(s: DataSource, ci: number, type: ColumnType): DataSource {
  return { ...s, columns: s.columns.map((c, i) => (i === ci ? { ...c, type } : c)), rows: s.rows.map((r) => r.map((v, i) => (i === ci ? parseCell(v, type) : v))), updatedAt: Date.now() };
}

// ── 집계 ─────────────────────────────────────────────────
function aggregate(vals: number[], agg: Aggregate): number {
  if (!vals.length) return 0;
  switch (agg) {
    case 'avg':
      return vals.reduce((a, b) => a + b, 0) / vals.length;
    case 'count':
      return vals.length;
    case 'max':
      return Math.max(...vals);
    case 'min':
      return Math.min(...vals);
    case 'none':
      return vals[vals.length - 1];
    default:
      return vals.reduce((a, b) => a + b, 0);
  }
}

function passFilter(s: DataSource, row: Cell[], b: DataBinding): boolean {
  const f = b.filter;
  if (!f || !f.col) return true;
  const ci = s.columns.findIndex((c) => c.key === f.col);
  if (ci < 0) return true;
  const v = row[ci];
  const sv = v === null ? '' : String(v);
  const nv = typeof v === 'number' ? v : Number(f.value);
  switch (f.op) {
    case 'eq':
      return sv === f.value;
    case 'neq':
      return sv !== f.value;
    case 'contains':
      return sv.includes(f.value);
    case 'gt':
      return typeof v === 'number' && v > Number(f.value);
    case 'lt':
      return typeof v === 'number' && v < Number(f.value);
    default:
      return Number.isNaN(nv) || true;
  }
}

export interface Grouped {
  labels: string[];
  /** y 열마다 그룹별 값 */
  series: number[][];
  yColumns: DataColumn[];
  /** 해석 못한 값·빈 값이라 계산에서 뺀 셀 수 */
  skipped: number;
  /** limit 때문에 숨긴 항목 수 */
  hidden: number;
}

/** 필터 → x로 묶기(처음 나온 순서, 날짜면 시간순) → y마다 집계 */
export function groupRows(s: DataSource, b: DataBinding): Grouped {
  const yIdx = b.y.map((k) => s.columns.findIndex((c) => c.key === k)).filter((i) => i >= 0);
  const xi = b.x ? s.columns.findIndex((c) => c.key === b.x) : -1;
  const rows = s.rows.filter((r) => passFilter(s, r, b));
  let skipped = 0;
  const order: string[] = [];
  const buckets = new Map<string, number[][]>();
  for (const r of rows) {
    const label = xi >= 0 ? (r[xi] === null ? '(빈 값)' : String(r[xi])) : '전체';
    if (!buckets.has(label)) {
      buckets.set(label, yIdx.map(() => []));
      order.push(label);
    }
    yIdx.forEach((ci, k) => {
      const v = r[ci];
      if (b.agg === 'count') return void buckets.get(label)![k].push(1);
      if (typeof v === 'number') buckets.get(label)![k].push(v);
      else skipped++;
    });
  }
  if (xi >= 0 && s.columns[xi].type === 'date') order.sort();
  const agg = b.agg === 'count' ? 'sum' : b.agg;
  let labels = order;
  let series = yIdx.map((_, k) => order.map((l) => aggregate(buckets.get(l)![k], agg)));
  let hidden = 0;
  if (b.limit && b.limit > 0 && labels.length > b.limit) {
    hidden = labels.length - b.limit;
    labels = labels.slice(-b.limit);
    series = series.map((v) => v.slice(-b.limit!));
  }
  return { labels, series, yColumns: yIdx.map((i) => s.columns[i]), skipped, hidden };
}

const kindOf = (c?: DataColumn): ValueKind => (c?.type === 'currency' ? 'currency' : c?.type === 'percent' ? 'percent' : 'count');

/** 표시용 라벨: 2026-11 → 11월, 2026-11-04 → 11.04 */
function shortLabel(l: string) {
  const m = l.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  if (!m) return l;
  return m[3] ? `${Number(m[2])}.${m[3]}` : `${Number(m[2])}월`;
}

function roundTo(v: number, decimals: number | null | undefined, divisor: number) {
  if (decimals === null || decimals === undefined) return v;
  const k = 10 ** decimals;
  return (Math.round((v / divisor) * k) / k) * divisor;
}

/**
 * 연결된 위젯의 data를 데이터 소스에서 계산한다. 연결이 없거나 소스가 없으면 null(위젯의 기존 data 사용).
 * 디자인·배치·크기는 건드리지 않는다.
 */
export function resolveData(w: WidgetInstance, sources: DataSource[] | undefined, divisor = 1): Record<string, unknown> | null {
  const b = w.binding;
  if (!b || !BINDABLE.includes(w.type)) return null;
  const s = sources?.find((x) => x.id === b.sourceId);
  if (!s || !b.y.length) return null;
  const g = groupRows(s, b);
  if (!g.series.length) return null;
  const kind = kindOf(g.yColumns[0]);
  const r = (v: number) => roundTo(v, b.decimals, kind === 'currency' ? divisor : 1);
  const pts = (k = 0): SeriesPoint[] => g.labels.map((l, i) => ({ label: shortLabel(l), value: r(g.series[k][i]) }));
  const base = w.data as unknown as Record<string, unknown>;
  switch (w.type) {
    case 'kpi': {
      const vals = g.series[0];
      const single = g.labels.length <= 1;
      return { ...base, kind, value: r(vals[vals.length - 1] ?? 0), previous: single ? null : r(vals[vals.length - 2]), series: single ? [] : pts() };
    }
    case 'treemap':
      return { ...base, kind, series: pts() };
    case 'waterfall':
      // 각 행 = 증감. 합계 항목은 편집기에서 추가한다 (연결 데이터에는 끝에 합계를 붙인다)
      return { ...base, kind, items: [...pts().map((p) => ({ label: p.label, value: p.value })), { label: '합계', value: 0, total: true }] };
    case 'combo':
      return { ...base, kind, lineKind: kindOf(g.yColumns[1]), columns: g.labels.map(shortLabel), rows: g.yColumns.map((c, k) => ({ label: c.name, values: g.series[k].map(r) })) };
    case 'area':
    case 'bar':
      return { ...base, kind, series: pts() };
    case 'donut':
      return { ...base, kind, segments: pts().filter((p) => p.value > 0) };
    case 'line':
    case 'stacked':
    case 'heatmap':
      return { ...base, kind, columns: g.labels.map(shortLabel), rows: g.yColumns.map((c, k) => ({ label: c.name, values: g.series[k].map(r) })) };
    case 'variance':
      return { ...base, kind, items: g.labels.map((l, i) => ({ label: shortLabel(l), actual: r(g.series[0][i]), plan: g.series[1] ? r(g.series[1][i]) : null })) };
    case 'gauge': {
      const v = g.series[0].reduce((a, x) => a + x, 0) / (g.labels.length || 1);
      const pct = b.target ? (v / b.target) * 100 : v;
      return { ...base, percent: Math.round(pct * 10) / 10 };
    }
    case 'progress': {
      const cur = g.series[0].reduce((a, x) => a + x, 0);
      const target = b.target ?? (g.series[1] ? g.series[1].reduce((a, x) => a + x, 0) : base.target);
      return { ...base, current: r(cur), target };
    }
    case 'table': {
      const cols = [...(b.x ? [s.columns.find((c) => c.key === b.x)!] : []), ...g.yColumns].filter(Boolean);
      const idx = cols.map((c) => s.columns.indexOf(c));
      const rows = s.rows.filter((row) => passFilter(s, row, b)).slice(b.limit ? -b.limit : 0);
      const fmt = (v: Cell, c: DataColumn) =>
        v === null ? '' : typeof v === 'number' ? (c.type === 'percent' ? `${v.toLocaleString('ko-KR', { maximumFractionDigits: b.decimals ?? 1 })}%` : v.toLocaleString('ko-KR', { maximumFractionDigits: b.decimals ?? 2 })) : String(v);
      return { columns: cols.map((c) => c.name), rows: rows.map((row) => idx.map((i, k) => fmt(row[i], cols[k]))) };
    }
    default:
      return null;
  }
}

/** 위젯에 연결 결과를 적용한 사본 (렌더러·출력이 공통으로 쓴다) */
export function boundWidget<W extends WidgetInstance>(w: W, sources: DataSource[] | undefined): W {
  if (!w.binding) return w;
  const d = resolveData(w, sources, unitDivisor('currency', w.style.currencyUnit));
  return d ? ({ ...w, data: d } as W) : w;
}

/** 연결이 이 위젯 크기에 비해 항목이 너무 많은지 (안내용) */
export function crowdedness(w: WidgetInstance, sources: DataSource[] | undefined, widthPx: number): { count: number; comfortable: number } | null {
  const b = w.binding;
  const s = sources?.find((x) => x.id === b?.sourceId);
  if (!b || !s) return null;
  const g = groupRows(s, { ...b, limit: null });
  const per = w.type === 'bar' || w.type === 'stacked' ? 34 : w.type === 'heatmap' ? 30 : w.type === 'donut' ? 9999 : 26;
  const comfortable = w.type === 'donut' ? 8 : w.type === 'table' ? 12 : Math.max(3, Math.floor((widthPx - 120) / per));
  return { count: w.type === 'table' ? s.rows.length : g.labels.length, comfortable };
}

/** 기존 위젯 데이터에서 데이터 소스를 만든다 (연결 시작용) */
export function sourceFromWidget(w: WidgetInstance): DataSource | null {
  const d = w.data as unknown as Record<string, unknown>;
  const kind = (d.kind as ValueKind) ?? 'count';
  const t: ColumnType = kind === 'currency' ? 'currency' : kind === 'percent' ? 'percent' : 'number';
  if (w.type === 'variance' && Array.isArray(d.items)) {
    const items = d.items as { label: string; actual: number | null; plan: number | null }[];
    const pl = String(d.planLabel || '계획');
    return { id: newId('ds'), name: `${w.title} 데이터`, columns: [{ key: '항목', name: '항목', type: 'text' }, { key: '실적', name: '실적', type: t }, { key: pl, name: pl, type: t }], rows: items.map((i) => [i.label, i.actual, i.plan]), updatedAt: Date.now() };
  }
  const series = (d.series ?? d.segments) as SeriesPoint[] | undefined;
  if (Array.isArray(series) && series.length) {
    return { id: newId('ds'), name: `${w.title} 데이터`, columns: [{ key: '항목', name: '항목', type: 'text' }, { key: '값', name: '값', type: t }], rows: series.map((p) => [p.label, p.value]), updatedAt: Date.now() };
  }
  if (Array.isArray(d.columns) && Array.isArray(d.rows) && (d.rows as unknown[]).length && typeof (d.rows as { values?: unknown }[])[0]?.values !== 'undefined') {
    const rows = d.rows as { label: string; values: number[] }[];
    const cols = d.columns as string[];
    return {
      id: newId('ds'),
      name: `${w.title} 데이터`,
      columns: [{ key: '항목', name: '항목', type: 'text' }, ...rows.map((r) => ({ key: r.label, name: r.label, type: t }))],
      rows: cols.map((c, i) => [c, ...rows.map((r) => r.values[i] ?? null)]),
      updatedAt: Date.now(),
    };
  }
  return null;
}
