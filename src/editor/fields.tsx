'use client';
import { useEffect, useId, useState } from 'react';
import type { SeriesPoint } from '@/shared-types';
import { IconPlus, IconTrash } from './icons';

/** 문자열 → 숫자. 쉼표·공백 허용. 실패 시 null */
export function parseNumber(s: string): number | null {
  const t = s.replace(/[,\s]/g, '');
  if (t === '' || t === '-' || t === '.') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** 표시 단위(divisor) 기준으로 입력받고, 원본 단위로 되돌려 저장한다. 금액은 원 단위 정수로 반올림. */
const toDisplay = (v: number, div: number) => {
  const x = v / div;
  return String(Math.round(x * 1e6) / 1e6);
};
const fromDisplay = (n: number, div: number) => (div === 1 ? n : Math.round(n * div));

export function NumberInput({
  value,
  onCommit,
  divisor = 1,
  nullable = false,
  label,
  testId,
}: {
  value: number | null;
  onCommit: (v: number | null) => void;
  divisor?: number;
  nullable?: boolean;
  label?: string;
  testId?: string;
}) {
  const external = value === null ? '' : toDisplay(value, divisor);
  const [draft, setDraft] = useState(external);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(external);
  }, [external, focused]);
  const parsed = parseNumber(draft);
  const invalid = draft.trim() !== '' && parsed === null;
  const missing = !nullable && draft.trim() === '';
  return (
    <input
      className="ds-input"
      inputMode="decimal"
      aria-label={label}
      aria-invalid={invalid || missing}
      value={draft}
      data-testid={testId}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setDraft(external);
      }}
      onChange={(e) => {
        const s = e.target.value;
        setDraft(s);
        const n = parseNumber(s);
        if (n !== null) onCommit(fromDisplay(n, divisor));
        else if (nullable && s.trim() === '') onCommit(null);
      }}
    />
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <div className="ds-field" role="group" aria-labelledby={id}>
      <div className="lbl" id={id}>
        <span>{label}</span>
        {hint ? <span className="hint">{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

export function SeriesEditor({
  series,
  onChange,
  divisor,
  testId,
}: {
  series: SeriesPoint[];
  onChange: (next: SeriesPoint[], key: string) => void;
  divisor: number;
  testId?: string;
}) {
  return (
    <div className="ds-series" data-testid={testId}>
      {series.map((p, i) => (
        <div className="row" key={i}>
          <input
            className="ds-input"
            aria-label={`항목 ${i + 1} 이름`}
            value={p.label}
            onChange={(e) => onChange(series.map((q, j) => (j === i ? { ...q, label: e.target.value } : q)), `label-${i}`)}
          />
          <NumberInput
            label={`항목 ${i + 1} 값`}
            value={p.value}
            divisor={divisor}
            testId={testId ? `${testId}-value-${i}` : undefined}
            onCommit={(v) => onChange(series.map((q, j) => (j === i ? { ...q, value: v ?? 0 } : q)), `value-${i}`)}
          />
          <button className="ds-icon" aria-label={`항목 ${i + 1} 삭제`} disabled={series.length <= 1} onClick={() => onChange(series.filter((_, j) => j !== i), 'remove')}>
            <IconTrash width={14} height={14} />
          </button>
        </div>
      ))}
      <button
        className="ds-btn"
        style={{ height: 28, justifySelf: 'start' }}
        onClick={() => onChange([...series, { label: `항목 ${series.length + 1}`, value: series[series.length - 1]?.value ?? 0 }], 'add')}
      >
        <IconPlus width={14} height={14} /> 항목 추가
      </button>
    </div>
  );
}
