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

// ── 숫자 표 편집: 행(계열) × 열(기간·항목) ──────────────────────
export function MatrixEditor({
  columns,
  rows,
  divisor,
  onChange,
  testId,
}: {
  columns: string[];
  rows: { label: string; values: number[] }[];
  divisor: number;
  onChange: (next: { columns: string[]; rows: { label: string; values: number[] }[] }, key: string) => void;
  testId?: string;
}) {
  const set = (c: string[], r: typeof rows, k: string) => onChange({ columns: c, rows: r }, k);
  return (
    <div className="ds-grid-edit" data-testid={testId}>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th />
              {columns.map((c, j) => (
                <th key={j}>
                  <input className="ds-input" aria-label={`열 ${j + 1} 이름`} value={c} onChange={(e) => set(columns.map((x, i) => (i === j ? e.target.value : x)), rows, `col-${j}`)} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <th>
                  <input className="ds-input" aria-label={`행 ${i + 1} 이름`} value={r.label} onChange={(e) => set(columns, rows.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)), `row-${i}`)} />
                </th>
                {columns.map((_, j) => (
                  <td key={j}>
                    <NumberInput
                      label={`${r.label} ${columns[j]} 값`}
                      value={r.values[j] ?? 0}
                      divisor={divisor}
                      testId={testId ? `${testId}-${i}-${j}` : undefined}
                      onCommit={(v) => set(columns, rows.map((x, k) => (k === i ? { ...x, values: columns.map((__, q) => (q === j ? (v ?? 0) : (x.values[q] ?? 0))) } : x)), `v-${i}-${j}`)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="actions">
        <button className="ds-btn" onClick={() => set(columns, [...rows, { label: `계열 ${rows.length + 1}`, values: columns.map(() => 0) }], 'add-row')}>
          <IconPlus width={13} height={13} /> 행
        </button>
        <button className="ds-btn" onClick={() => set([...columns, `열 ${columns.length + 1}`], rows.map((r) => ({ ...r, values: [...r.values, r.values[r.values.length - 1] ?? 0] })), 'add-col')}>
          <IconPlus width={13} height={13} /> 열
        </button>
        <button className="ds-btn" disabled={rows.length <= 1} onClick={() => set(columns, rows.slice(0, -1), 'del-row')}>
          행 −
        </button>
        <button className="ds-btn" disabled={columns.length <= 1} onClick={() => set(columns.slice(0, -1), rows.map((r) => ({ ...r, values: r.values.slice(0, -1) })), 'del-col')}>
          열 −
        </button>
      </div>
    </div>
  );
}

// ── 글자 표 편집 ──────────────────────────────────────
export function TextTableEditor({
  columns,
  rows,
  onChange,
  fixedColumns = false,
  testId,
}: {
  columns: string[];
  rows: string[][];
  onChange: (next: { columns: string[]; rows: string[][] }, key: string) => void;
  fixedColumns?: boolean;
  testId?: string;
}) {
  const set = (c: string[], r: string[][], k: string) => onChange({ columns: c, rows: r }, k);
  return (
    <div className="ds-grid-edit" data-testid={testId}>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {columns.map((c, j) => (
                <th key={j}>
                  <input className="ds-input" aria-label={`머리글 ${j + 1}`} value={c} readOnly={fixedColumns} onChange={(e) => set(columns.map((x, i) => (i === j ? e.target.value : x)), rows, `col-${j}`)} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {columns.map((_, j) => (
                  <td key={j}>
                    <input
                      className="ds-input"
                      aria-label={`${i + 1}행 ${columns[j]}`}
                      value={r[j] ?? ''}
                      data-testid={testId ? `${testId}-${i}-${j}` : undefined}
                      onChange={(e) => set(columns, rows.map((x, k) => (k === i ? columns.map((__, q) => (q === j ? e.target.value : (x[q] ?? ''))) : x)), `c-${i}-${j}`)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="actions">
        <button className="ds-btn" onClick={() => set(columns, [...rows, columns.map(() => '')], 'add-row')}>
          <IconPlus width={13} height={13} /> 행
        </button>
        <button className="ds-btn" disabled={rows.length <= 1} onClick={() => set(columns, rows.slice(0, -1), 'del-row')}>
          행 −
        </button>
        {fixedColumns ? null : (
          <>
            <button className="ds-btn" onClick={() => set([...columns, `열 ${columns.length + 1}`], rows.map((r) => [...r, '']), 'add-col')}>
              <IconPlus width={13} height={13} /> 열
            </button>
            <button className="ds-btn" disabled={columns.length <= 1} onClick={() => set(columns.slice(0, -1), rows.map((r) => r.slice(0, columns.length - 1)), 'del-col')}>
              열 −
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ── 체크리스트 편집 ──────────────────────────────────────
export function ChecklistEditor({ items, onChange, testId }: { items: { text: string; done: boolean }[]; onChange: (next: { text: string; done: boolean }[], key: string) => void; testId?: string }) {
  return (
    <div className="ds-series" data-testid={testId}>
      {items.map((it, i) => (
        <div className="row check" key={i}>
          <input type="checkbox" aria-label={`${it.text} 완료`} checked={it.done} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)), `done-${i}`)} data-testid={testId ? `${testId}-done-${i}` : undefined} />
          <input className="ds-input" aria-label={`할 일 ${i + 1}`} value={it.text} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)), `text-${i}`)} />
          <button className="ds-icon" aria-label={`할 일 ${i + 1} 삭제`} onClick={() => onChange(items.filter((_, j) => j !== i), 'remove')}>
            <IconTrash width={14} height={14} />
          </button>
        </div>
      ))}
      <button className="ds-btn" style={{ height: 28, justifySelf: 'start' }} onClick={() => onChange([...items, { text: '새 할 일', done: false }], 'add')}>
        <IconPlus width={14} height={14} /> 할 일 추가
      </button>
    </div>
  );
}

// ── 이미지 업로드: 브라우저 안에서 최대 1600px로 줄여 data URL로 저장 (서버 전송 없음) ──
export function ImageField({ value, onChange, testId }: { value: string; onChange: (src: string) => void; testId?: string }) {
  const [err, setErr] = useState('');
  const onFile = async (file: File | undefined) => {
    setErr('');
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return setErr('PNG·JPG·WEBP·GIF만 올릴 수 있습니다');
    if (file.size > 15 * 1024 * 1024) return setErr('15MB 이하 이미지만 올릴 수 있습니다');
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
      onChange(c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.88));
    } catch {
      setErr('이미지를 읽지 못했습니다');
    }
  };
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="ds-input" onChange={(e) => onFile(e.target.files?.[0])} data-testid={testId} />
      {value ? (
        <button className="ds-btn" style={{ justifySelf: 'start', height: 28 }} onClick={() => onChange('')}>
          이미지 지우기
        </button>
      ) : null}
      {err ? <span style={{ color: 'var(--danger)', fontSize: 12 }}>{err}</span> : null}
    </div>
  );
}

// ── 실적 vs 계획 항목 ──
type VItem = { label: string; actual: number | null; plan: number | null };
export function VarianceEditor({ items, divisor, planLabel, onChange, testId }: { items: VItem[]; divisor: number; planLabel: string; onChange: (next: VItem[], key: string) => void; testId?: string }) {
  const set = (i: number, p: Partial<VItem>, k: string) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)), `${k}-${i}`);
  return (
    <div className="ds-series" data-testid={testId}>
      <div className="row vhead">
        <span>항목</span>
        <span>실적</span>
        <span>{planLabel || '계획'}</span>
        <span />
      </div>
      {items.map((it, i) => (
        <div className="row variance" key={i}>
          <input className="ds-input" aria-label={`${i + 1}번 항목 이름`} value={it.label} onChange={(e) => set(i, { label: e.target.value }, 'label')} />
          <NumberInput value={it.actual} divisor={divisor} nullable label={`${it.label} 실적`} testId={testId ? `${testId}-actual-${i}` : undefined} onCommit={(n) => set(i, { actual: n }, 'actual')} />
          <NumberInput value={it.plan} divisor={divisor} nullable label={`${it.label} ${planLabel}`} testId={testId ? `${testId}-plan-${i}` : undefined} onCommit={(n) => set(i, { plan: n }, 'plan')} />
          <button className="ds-icon" aria-label={`${it.label} 삭제`} onClick={() => onChange(items.filter((_, j) => j !== i), 'remove')}>
            <IconTrash width={14} height={14} />
          </button>
        </div>
      ))}
      <button className="ds-btn" style={{ height: 28, justifySelf: 'start' }} onClick={() => onChange([...items, { label: '새 항목', actual: null, plan: null }], 'add')}>
        <IconPlus width={14} height={14} /> 항목 추가
      </button>
    </div>
  );
}

// ── 인사이트 · 리스크 ──
type IItem = { level: 'good' | 'info' | 'warn' | 'risk'; text: string };
export function InsightEditor({ items, onChange, testId }: { items: IItem[]; onChange: (next: IItem[], key: string) => void; testId?: string }) {
  return (
    <div className="ds-series" data-testid={testId}>
      {items.map((it, i) => (
        <div className="row insight" key={i}>
          <select className="ds-input" aria-label={`${i + 1}번 상태`} value={it.level} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, level: e.target.value as IItem['level'] } : x)), `level-${i}`)}>
            <option value="good">긍정</option>
            <option value="info">참고</option>
            <option value="warn">주의</option>
            <option value="risk">위험</option>
          </select>
          <textarea className="ds-input" rows={2} aria-label={`${i + 1}번 내용`} value={it.text} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)), `text-${i}`)} />
          <button className="ds-icon" aria-label={`${i + 1}번 삭제`} onClick={() => onChange(items.filter((_, j) => j !== i), 'remove')}>
            <IconTrash width={14} height={14} />
          </button>
        </div>
      ))}
      <button className="ds-btn" style={{ height: 28, justifySelf: 'start' }} onClick={() => onChange([...items, { level: 'info', text: '' }], 'add')}>
        <IconPlus width={14} height={14} /> 내용 추가
      </button>
    </div>
  );
}

// ── 워터폴 항목 ──
type WItem = { label: string; value: number; total?: boolean };
export function WaterfallEditor({ items, divisor, onChange, testId }: { items: WItem[]; divisor: number; onChange: (next: WItem[], key: string) => void; testId?: string }) {
  const set = (i: number, p: Partial<WItem>, k: string) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)), `${k}-${i}`);
  return (
    <div className="ds-series" data-testid={testId}>
      {items.map((it, i) => (
        <div className="row waterfall" key={i}>
          <input className="ds-input" aria-label={`${i + 1}번 항목`} value={it.label} onChange={(e) => set(i, { label: e.target.value }, 'label')} />
          {it.total ? (
            <span className="ds-auto">합계 자동</span>
          ) : (
            <NumberInput value={it.value} divisor={divisor} label={`${it.label} 증감`} testId={testId ? `${testId}-v-${i}` : undefined} onCommit={(n) => set(i, { value: n ?? 0 }, 'value')} />
          )}
          <label className="ds-mini" title="이 지점까지의 합계로 표시">
            <input type="checkbox" checked={!!it.total} onChange={(e) => set(i, { total: e.target.checked }, 'total')} />합계
          </label>
          <button className="ds-icon" aria-label={`${it.label} 삭제`} onClick={() => onChange(items.filter((_, j) => j !== i), 'remove')}>
            <IconTrash width={14} height={14} />
          </button>
        </div>
      ))}
      <button className="ds-btn" style={{ height: 28, justifySelf: 'start' }} onClick={() => onChange([...items, { label: '새 항목', value: 0 }], 'add')}>
        <IconPlus width={14} height={14} /> 항목 추가
      </button>
    </div>
  );
}

// ── 상태 요약 항목 ──
type SItem = { label: string; status: 'ok' | 'warn' | 'risk' | 'off'; value: string; note: string };
export function StatusEditor({ items, onChange, testId }: { items: SItem[]; onChange: (next: SItem[], key: string) => void; testId?: string }) {
  const set = (i: number, p: Partial<SItem>, k: string) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)), `${k}-${i}`);
  return (
    <div className="ds-series" data-testid={testId}>
      {items.map((it, i) => (
        <div className="row status" key={i}>
          <select className="ds-input" aria-label={`${it.label} 상태`} value={it.status} onChange={(e) => set(i, { status: e.target.value as SItem['status'] }, 'status')} data-testid={testId ? `${testId}-s-${i}` : undefined}>
            <option value="ok">정상</option>
            <option value="warn">주의</option>
            <option value="risk">위험</option>
            <option value="off">중지</option>
          </select>
          <input className="ds-input" aria-label="항목" value={it.label} onChange={(e) => set(i, { label: e.target.value }, 'label')} />
          <input className="ds-input" aria-label="값" value={it.value} onChange={(e) => set(i, { value: e.target.value }, 'value')} />
          <button className="ds-icon" aria-label={`${it.label} 삭제`} onClick={() => onChange(items.filter((_, j) => j !== i), 'remove')}>
            <IconTrash width={14} height={14} />
          </button>
          <input className="ds-input note" aria-label="설명" placeholder="설명 (선택)" value={it.note} onChange={(e) => set(i, { note: e.target.value }, 'note')} />
        </div>
      ))}
      <button className="ds-btn" style={{ height: 28, justifySelf: 'start' }} onClick={() => onChange([...items, { label: '새 항목', status: 'ok', value: '', note: '' }], 'add')}>
        <IconPlus width={14} height={14} /> 항목 추가
      </button>
    </div>
  );
}
