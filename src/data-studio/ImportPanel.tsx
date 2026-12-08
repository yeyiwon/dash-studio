'use client';
// 가져오기: 파일(CSV·TSV·Excel) 또는 붙여넣기 → 미리보기(머리글·열 선택·유형) → 새 데이터 또는 교체
import { useMemo, useState } from 'react';
import type { ColumnType, DataSource, WidgetInstance } from '@/shared-types';
import { COLUMN_TYPES, buildSource, cellIssue, checkFileSize, checkTable, parseCell, parseDelimited, planImport, type ImportPlan } from '@/data-engine';

type Raw = unknown[][];
interface Loaded {
  name: string;
  sheets: { name: string; rows: Raw }[];
}

export async function readFile(file: File): Promise<Loaded> {
  const base = file.name.replace(/\.[^.]+$/, '');
  checkFileSize(file.size);
  if (!/\.(xlsx|xls|csv|tsv|txt)$/i.test(file.name)) throw new Error('CSV·TSV·TXT·XLSX 파일만 가져올 수 있습니다.');
  if (/\.xlsx$/i.test(file.name)) {
    const { default: readXlsxFile } = await import('read-excel-file/browser');
    const sheets = await readXlsxFile(file);
    return { name: base, sheets: sheets.map((s) => ({ name: s.sheet, rows: checkTable(s.data as Raw) })) };
  }
  if (/\.xls$/i.test(file.name)) throw new Error('예전 Excel 형식(.xls)은 읽을 수 없습니다. Excel에서 .xlsx 또는 CSV로 저장한 뒤 가져오세요.');
  const text = await file.text();
  if (text.includes('\u0000')) throw new Error('텍스트 표 파일이 아닙니다. CSV로 저장한 파일인지 확인해 주세요.');
  return { name: base, sheets: [{ name: base, rows: checkTable(parseDelimited(text)) }] };
}

export function ImportPanel({
  initial,
  target,
  widgets,
  onCancel,
  onDone,
}: {
  initial: Loaded;
  /** 교체할 소스 (없으면 새로 만든다) */
  target: DataSource | null;
  widgets: WidgetInstance[];
  onCancel(): void;
  onDone(source: DataSource): void;
}) {
  const [sheet, setSheet] = useState(0);
  const raw = initial.sheets[sheet]?.rows ?? [];
  const [plan, setPlan] = useState<ImportPlan>(() => planImport(raw));
  const [name, setName] = useState(target?.name ?? initial.name);
  const pickSheet = (i: number) => {
    setSheet(i);
    setPlan(planImport(initial.sheets[i].rows, plan.header));
  };
  const setHeader = (header: boolean) => setPlan(planImport(raw, header));
  const patch = (i: number, p: Partial<{ include: boolean; type: ColumnType; name: string }>) =>
    setPlan((pl) => ({
      ...pl,
      include: pl.include.map((v, k) => (k === i && p.include !== undefined ? p.include : v)),
      types: pl.types.map((v, k) => (k === i && p.type ? p.type : v)),
      names: pl.names.map((v, k) => (k === i && p.name !== undefined ? p.name : v)),
    }));

  const body = (plan.header ? raw.slice(1) : raw).filter((r) => r.some((c) => c !== null && c !== undefined && String(c).trim() !== ''));
  // 교체할 때는 새 열을 이름으로 기존 열에 맞춘다 — 표에서 이름을 바꾼 열도 같은 연결(key)을 유지한다
  const built = useMemo(() => {
    const b = buildSource(raw, plan, name, target?.id, initial.name);
    if (!target) return b;
    const norm = (x: string) => x.trim().toLowerCase();
    const used = new Set<string>();
    const columns = b.columns.map((c) => {
      const hit = target.columns.find((o) => !used.has(o.key) && (norm(o.name) === norm(c.name) || norm(o.key) === norm(c.name)));
      if (!hit) return c;
      used.add(hit.key);
      return { ...c, key: hit.key };
    });
    // 맞추지 못한 새 열의 key가 기존 key와 겹치지 않게
    const keys = new Set(columns.map((c) => c.key));
    const fixed = columns.map((c) => (target.columns.some((o) => o.key === c.key) && !used.has(c.key) && keys.has(c.key) ? { ...c, key: `${c.key}_new` } : c));
    return { ...b, columns: fixed };
  }, [raw, plan, name, target, initial.name]);
  const issues = useMemo(() => {
    let invalid = 0;
    let missing = 0;
    built.rows.forEach((r) => built.columns.forEach((c, i) => {
      const k = cellIssue(r[i], c.type);
      if (k === 'invalid') invalid++;
      if (k === 'missing') missing++;
    }));
    return { invalid, missing };
  }, [built]);
  // 교체 시 연결이 끊길 위젯 (열 이름이 사라진 경우)
  const linkedAll = target ? widgets.filter((w) => w.binding?.sourceId === target.id) : [];
  const broken = linkedAll.filter((w) => [w.binding!.x, ...w.binding!.y].some((k) => k && !built.columns.some((c) => c.key === k)));
  // 사라진 열 (교체 후 연결이 끊기거나 계산에서 빠지는 열)
  const lost = target ? target.columns.filter((o) => !built.columns.some((c) => c.key === o.key)).map((o) => o.name) : [];
  const width = plan.names.length;
  const preview = body.slice(0, 8);

  return (
    <div className="dx-import" role="dialog" aria-label="데이터 가져오기 미리보기" data-testid="import-panel">
      <header>
        <div>
          <h3>{target ? `‘${target.name}’ 데이터 교체` : '데이터 가져오기'}</h3>
          <p>
            {initial.name} · {body.length}행 × {width}열 — 파일은 이 브라우저 안에서만 읽습니다
          </p>
        </div>
        {initial.sheets.length > 1 ? (
          <label className="dx-inline">
            시트
            <select value={sheet} onChange={(e) => pickSheet(Number(e.target.value))} data-testid="import-sheet">
              {initial.sheets.map((s, i) => (
                <option key={s.name + i} value={i}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="dx-inline">
          <input type="checkbox" checked={plan.header} onChange={(e) => setHeader(e.target.checked)} data-testid="import-header" />첫 행은 머리글
        </label>
        {!target ? (
          <label className="dx-inline">
            이름
            <input className="dx-text" value={name} onChange={(e) => setName(e.target.value)} data-testid="import-name" />
          </label>
        ) : null}
      </header>

      <div className="dx-preview-wrap">
        <table className="dx-preview">
          <thead>
            <tr>
              {plan.names.map((n, i) => (
                <th key={i} data-off={!plan.include[i] || undefined}>
                  <label className="dx-colpick">
                    <input type="checkbox" checked={plan.include[i]} onChange={(e) => patch(i, { include: e.target.checked })} data-testid={`import-col-${i}`} />
                    <input className="dx-text" value={n} onChange={(e) => patch(i, { name: e.target.value })} aria-label={`${i + 1}열 이름`} />
                  </label>
                  <select value={plan.types[i]} onChange={(e) => patch(i, { type: e.target.value as ColumnType })} aria-label={`${n} 유형`} data-testid={`import-type-${i}`}>
                    {COLUMN_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {preview.map((r, ri) => (
              <tr key={ri}>
                {plan.names.map((_, i) => {
                  const v = parseCell(r[i], plan.types[i]);
                  const iss = plan.include[i] ? cellIssue(v, plan.types[i]) : null;
                  return (
                    <td key={i} data-issue={iss ?? undefined} data-off={!plan.include[i] || undefined}>
                      {r[i] instanceof Date ? String(v) : String(r[i] ?? '')}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {body.length > preview.length ? <p className="dx-more">외 {body.length - preview.length}행</p> : null}
      </div>

      <footer>
        <div className="dx-summary" data-testid="import-summary">
          {issues.invalid || issues.missing ? (
            <>
              {issues.invalid ? <b className="bad">해석하지 못한 값 {issues.invalid}개</b> : null}
              {issues.missing ? <b className="miss">빈 값 {issues.missing}개</b> : null}
              <span>가져온 뒤 표에서 붉은 칸을 고치거나, 열 유형을 텍스트로 바꿀 수 있습니다. 해석하지 못한 값은 계산에서 빠집니다.</span>
            </>
          ) : (
            <span>모든 값이 열 유형에 맞습니다.</span>
          )}
          {lost.length ? <b className="bad" data-testid="import-lost">새 데이터에 없는 열: {lost.join(', ')}</b> : null}
          {broken.length ? <b className="bad" data-testid="import-broken">연결이 끊길 위젯: {broken.map((w) => w.title).join(', ')} — 같은 열 이름을 쓰면 연결이 유지됩니다</b> : null}
          {target && linkedAll.length > broken.length ? (
            <span data-testid="import-updates">연결된 위젯 {linkedAll.length - broken.length}개가 새 값으로 바뀝니다 · 위치·크기·디자인은 그대로 · 교체 후 ⌘Z로 되돌릴 수 있습니다</span>
          ) : null}
        </div>
        <button className="ds-btn" onClick={onCancel}>
          취소
        </button>
        <button className="ds-btn primary" disabled={!built.columns.length || !built.rows.length} onClick={() => onDone(built)} data-testid="import-confirm">
          {target ? '데이터 교체' : '가져오기'} · {built.rows.length}행 {built.columns.length}열
        </button>
      </footer>
    </div>
  );
}
