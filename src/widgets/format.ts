// 숫자 표시 형식. 저장된 원본 값은 바꾸지 않고, 표시 문자열만 만든다.
import type { CurrencyUnit, ValueKind } from '@/shared-types';

export interface FormattedValue {
  prefix: string;
  number: string;
  suffix: string;
}

const UNIT: Record<CurrencyUnit, { div: number; suffix: string; label: string }> = {
  won: { div: 1, suffix: '원', label: '원' },
  thousand: { div: 1e3, suffix: '천', label: '천원' },
  million: { div: 1e6, suffix: '백만', label: '백만원' },
  hundredMillion: { div: 1e8, suffix: '억', label: '억원' },
};

export const CURRENCY_UNIT_OPTIONS: { value: CurrencyUnit; label: string }[] = (
  Object.keys(UNIT) as CurrencyUnit[]
).map((k) => ({ value: k, label: UNIT[k].label }));

function grouped(n: number, decimals: number): string {
  return n.toLocaleString('ko-KR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function decimalsFor(unit: CurrencyUnit, scaled: number): number {
  if (unit === 'hundredMillion') return Math.abs(scaled) < 100 ? 1 : 0;
  if (unit === 'million') return Math.abs(scaled) < 10 ? 1 : 0;
  return 0;
}

export function formatValue(
  value: number,
  kind: ValueKind,
  unit: CurrencyUnit,
  countSuffix = '',
): FormattedValue {
  if (!Number.isFinite(value)) return { prefix: '', number: '—', suffix: '' };
  if (kind === 'percent') return { prefix: '', number: grouped(value, 1), suffix: '%' };
  if (kind === 'count') return { prefix: '', number: grouped(value, Number.isInteger(value) ? 0 : 1), suffix: countSuffix };
  const u = UNIT[unit];
  const scaled = value / u.div;
  if (unit === 'won') return { prefix: '₩', number: grouped(scaled, 0), suffix: '' };
  return { prefix: '₩', number: grouped(scaled, decimalsFor(unit, scaled)), suffix: u.suffix };
}

/** 축·라벨용 짧은 표기 (₩ 생략) */
export function formatShort(value: number, kind: ValueKind, unit: CurrencyUnit, countSuffix = ''): string {
  const f = formatValue(value, kind, unit, countSuffix);
  if (kind === 'currency' && unit === 'won') return f.number;
  return `${f.number}${f.suffix}`;
}

export function formatFull(value: number, kind: ValueKind, unit: CurrencyUnit, countSuffix = ''): string {
  const f = formatValue(value, kind, unit, countSuffix);
  return `${f.prefix}${f.number}${f.suffix}`;
}

export function unitLabel(kind: ValueKind, unit: CurrencyUnit, countSuffix = ''): string {
  if (kind === 'percent') return '%';
  if (kind === 'count') return countSuffix;
  return UNIT[unit].label;
}

export function percentChange(value: number, previous: number | null): number | null {
  if (previous === null || previous === 0 || !Number.isFinite(previous)) return null;
  return ((value - previous) / Math.abs(previous)) * 100;
}

/** 입력 필드에서 쓰는 표시 단위 배수 (예: 억원 → 1e8) */
export function unitDivisor(kind: ValueKind, unit: CurrencyUnit): number {
  return kind === 'currency' ? UNIT[unit].div : 1;
}

/** 축 눈금: 정수면 소수점을 생략한다 (15.0억 → 15억) */
export function formatTick(value: number, kind: ValueKind, unit: CurrencyUnit, countSuffix = ''): string {
  const div = unitDivisor(kind, unit);
  const scaled = value / div;
  if (kind === 'currency' && Number.isInteger(Math.round(scaled * 1e6) / 1e6)) {
    const n = Math.round(scaled).toLocaleString('ko-KR');
    return unit === 'won' ? n : `${n}${UNIT[unit].suffix}`;
  }
  return formatShort(value, kind, unit, countSuffix);
}

/** 비교 기준 라벨 */
export const BASIS_LABEL = { mom: '전월', yoy: '전년 동기', prev: '이전 기간', target: '목표', budget: '예산' } as const;
export type Basis = keyof typeof BASIS_LABEL;

/**
 * 증감: 퍼센트 지표는 퍼센트포인트(%p) 차이, 그 밖에는 증감률(%).
 * 이전 값이 없거나 0이면(증감률 정의 불가) null.
 */
export function deltaOf(value: number, previous: number | null, kind: ValueKind): { amount: number; unit: '%' | '%p' } | null {
  if (previous === null || !Number.isFinite(previous) || !Number.isFinite(value)) return null;
  if (kind === 'percent') return { amount: value - previous, unit: '%p' };
  const pc = percentChange(value, previous);
  return pc === null ? null : { amount: pc, unit: '%' };
}

/** 좋은 변화인가: 증가가 좋은 지표/감소가 좋은 지표. 변화 0은 중립 */
export function judge(amount: number, polarity: 'up-good' | 'down-good'): 'good' | 'bad' | 'flat' {
  if (Math.abs(amount) < 0.05) return 'flat';
  return (amount > 0) === (polarity === 'up-good') ? 'good' : 'bad';
}

export const fmtDelta = (d: { amount: number; unit: string }) => `${Math.abs(d.amount).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}${d.unit}`;
