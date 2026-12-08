'use client';
// Data Studio — 프로젝트의 데이터 소스를 표로 편집한다. 연결된 위젯은 즉시 함께 바뀐다. 모든 처리는 브라우저 안에서.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Cell, ColumnType, DataSource } from '@/shared-types';
import { useProjectStore } from '@/project-store/store';
import { COLUMN_TYPES, cellIssue, checkTable, emptySource, parseCell, parseDelimited, retypeColumn, sourceIssues } from '@/data-engine';
import { ImportPanel, readFile } from './ImportPanel';
import { suggestWidgets, suggestionFor, suggestionTypes, type WidgetSuggestion } from '@/data-engine/recommend';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import { IconClose } from '@/editor/icons';
import './data-studio.css';

const MAX_ROWS = 400;
const NO_SOURCES: DataSource[] = [];
type Loaded = Awaited<ReturnType<typeof readFile>>;

export function DataStudio() {
  const sources = useProjectStore((s) => s.project.dataSources ?? NO_SOURCES);
  const widgets = useProjectStore((s) => s.project.widgets);
  const want = useProjectStore((s) => s.dataStudio.sourceId);
  const { upsertSource, removeSource, closeDataStudio, select } = useProjectStore.getState();
  const [activeId, setActiveId] = useState<string | null>(want ?? sources[0]?.id ?? null);
  const active = sources.find((s) => s.id === activeId) ?? sources[0] ?? null;
  const [importing, setImporting] = useState<{ loaded: Loaded; target: DataSource | null } | null>(null);
  const [paste, setPaste] = useState<{ target: DataSource | null; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<DataSource | null>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !importing && !paste && closeDataStudio();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [importing, paste, closeDataStudio]);

  const pickFile = (target: DataSource | null) => {
    replaceTarget.current = target;
    fileRef.current?.click();
  };
  const onFile = async (f: File) => {
    setError(null);
    try {
      const loaded = await readFile(f);
      if (!loaded.sheets.some((s) => s.rows.length)) throw new Error('파일에 읽을 수 있는 표가 없습니다.');
      setImporting({ loaded, target: replaceTarget.current });
    } catch (e) {
      setError(`‘${f.name}’을 읽지 못했습니다 — ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const finish = (s: DataSource) => {
    upsertSource(s);
    setActiveId(s.id);
    setImporting(null);
    setPaste(null);
  };

  const linked = (id: string) => widgets.filter((w) => w.binding?.sourceId === id);

  return (
    <div className="dx" role="dialog" aria-label="Data Studio" data-testid="data-studio">
      <aside className="dx-rail">
        <div className="dx-rail-head">
          <b>Data Studio</b>
          <span>이 프로젝트의 데이터</span>
        </div>
        <nav>
          {sources.map((s) => {
            const iss = sourceIssues(s);
            return (
              <button key={s.id} aria-current={s.id === active?.id || undefined} onClick={() => setActiveId(s.id)} data-testid="source-item">
                <b>{s.name}</b>
                <span>
                  {s.rows.length}행 · {s.columns.length}열 · 위젯 {linked(s.id).length}
                  {iss.invalid ? <em> · 오류 {iss.invalid}</em> : null}
                </span>
              </button>
            );
          })}
          {!sources.length ? <p className="dx-hint">아직 데이터가 없습니다. 아래에서 표를 만들거나 파일을 가져오세요.</p> : null}
        </nav>
        <div className="dx-rail-add">
          <button onClick={() => pickFile(null)} data-testid="import-file">
            파일 가져오기 <small>CSV · TSV · Excel(.xlsx)</small>
          </button>
          <button onClick={() => setPaste({ target: null, text: '' })} data-testid="import-paste">
            붙여넣기 <small>Excel·시트에서 복사한 표</small>
          </button>
          <button
            onClick={() => {
              const s = emptySource(`데이터 ${sources.length + 1}`);
              upsertSource(s);
              setActiveId(s.id);
            }}
            data-testid="new-source"
          >
            빈 표 만들기
          </button>
        </div>
        <input ref={fileRef} type="file" hidden accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv" data-testid="file-input" onChange={(e) => (e.target.files?.[0] && onFile(e.target.files[0]), (e.target.value = ''))} />
      </aside>

      <section className="dx-main">
        <button className="dx-close ds-icon" onClick={closeDataStudio} aria-label="닫기" data-testid="close-data-studio">
          <IconClose />
        </button>
        {error ? (
          <div className="dx-error" role="alert">
            {error}
          </div>
        ) : null}
        {active ? (
          <SourceEditor
            key={active.id}
            source={active}
            linked={linked(active.id).map((w) => ({ id: w.id, title: w.title }))}
            onChange={(s, key) => upsertSource(s, key)}
            onReplaceFile={() => pickFile(active)}
            onReplacePaste={() => setPaste({ target: active, text: '' })}
            onDelete={() => removeSource(active.id)}
            onGoWidget={(id) => (closeDataStudio(), select(id))}
          />
        ) : (
          <div className="dx-empty">
            <h2>표 하나로 여러 위젯을 움직이세요</h2>
            <p>데이터를 가져온 뒤 위젯 설정의 ‘데이터 연결’에서 열을 고르면, 이 표를 고칠 때 연결된 KPI·막대·선 그래프가 함께 바뀝니다. 위치·크기·디자인은 그대로입니다.</p>
          </div>
        )}
      </section>

      {paste ? (
        <div className="dx-modal" onPointerDown={(e) => e.target === e.currentTarget && setPaste(null)}>
          <div className="dx-paste" role="dialog" aria-label="붙여넣기">
            <h3>{paste.target ? `‘${paste.target.name}’에 붙여넣어 교체` : '표 붙여넣기'}</h3>
            <p>Excel·Google 시트에서 셀을 복사해(⌘C) 아래에 붙여넣으세요(⌘V). CSV 텍스트도 됩니다.</p>
            <textarea autoFocus value={paste.text} onChange={(e) => setPaste({ ...paste, text: e.target.value })} placeholder={'월\t매출\n1월\t1200\n2월\t1350'} data-testid="paste-text" />
            <div>
              <button className="ds-btn" onClick={() => setPaste(null)}>
                취소
              </button>
              <button
                className="ds-btn primary"
                disabled={!paste.text.trim()}
                onClick={() => {
                  let rows: string[][];
                  try {
                    rows = checkTable(parseDelimited(paste.text));
                  } catch (e) {
                    setError(e instanceof Error ? e.message : String(e));
                    return;
                  }
                  setImporting({ loaded: { name: paste.target?.name ?? '붙여넣은 데이터', sheets: [{ name: '붙여넣기', rows }] }, target: paste.target });
                  setPaste(null);
                }}
                data-testid="paste-next"
              >
                미리보기
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {importing ? (
        <div className="dx-modal">
          <ImportPanel initial={importing.loaded} target={importing.target} widgets={widgets} onCancel={() => setImporting(null)} onDone={finish} />
        </div>
      ) : null}
    </div>
  );
}

function SourceEditor({
  source,
  linked,
  onChange,
  onReplaceFile,
  onReplacePaste,
  onDelete,
  onGoWidget,
}: {
  source: DataSource;
  linked: { id: string; title: string }[];
  onChange(s: DataSource, key?: string): void;
  onReplaceFile(): void;
  onReplacePaste(): void;
  onDelete(): void;
  onGoWidget(id: string): void;
}) {
  const issues = useMemo(() => sourceIssues(source), [source]);
  const gridRef = useRef<HTMLDivElement>(null);
  const [issueAt, setIssueAt] = useState(0);
  const [confirmDel, setConfirmDel] = useState(false);
  const [suggest, setSuggest] = useState(false);
  const cols = source.columns;

  const setCell = (r: number, c: number, raw: string) => {
    const rows = source.rows.map((row) => [...row]);
    const v: Cell = parseCell(raw, cols[c].type);
    if ((rows[r][c] ?? null) === v) return;
    rows[r][c] = v;
    onChange({ ...source, rows }, `cell:${source.id}:${r}:${c}`);
  };
  /** 셀에 여러 칸을 붙여넣으면 그 칸부터 표처럼 채운다 (필요하면 행을 늘린다) */
  const pasteBlock = (r0: number, c0: number, text: string) => {
    const block = parseDelimited(text);
    const rows = source.rows.map((row) => [...row]);
    block.forEach((br, i) => {
      const r = r0 + i;
      while (rows.length <= r) rows.push(cols.map(() => null));
      br.forEach((v, j) => {
        const c = c0 + j;
        if (c < cols.length) rows[r][c] = parseCell(v, cols[c].type);
      });
    });
    onChange({ ...source, rows });
  };
  const setColumn = (c: number, p: { name?: string; type?: ColumnType }) => {
    if (p.type) return onChange(retypeColumn(source, c, p.type));
    // 열 이름은 key와 분리 — 이름을 바꿔도 위젯 연결은 유지된다
    onChange({ ...source, columns: cols.map((col, i) => (i === c ? { ...col, name: p.name ?? col.name } : col)) }, `col:${source.id}:${c}`);
  };
  const addRow = () => onChange({ ...source, rows: [...source.rows, cols.map(() => null)] });
  const delRow = (r: number) => onChange({ ...source, rows: source.rows.filter((_, i) => i !== r) });
  const addCol = () => {
    let n = cols.length + 1;
    while (cols.some((c) => c.key === `열 ${n}`)) n++;
    onChange({ ...source, columns: [...cols, { key: `열 ${n}`, name: `열 ${n}`, type: 'number' }], rows: source.rows.map((r) => [...r, null]) });
  };
  const delCol = (c: number) => onChange({ ...source, columns: cols.filter((_, i) => i !== c), rows: source.rows.map((r) => r.filter((_, i) => i !== c)) });
  const goIssue = () => {
    const list = issues.cells;
    if (!list.length) return;
    const it = list[issueAt % list.length];
    setIssueAt((n) => n + 1);
    const el = gridRef.current?.querySelector<HTMLInputElement>(`[data-cell="${it.r}:${it.c}"]`);
    el?.focus();
    el?.scrollIntoView({ block: 'center', inline: 'center' });
  };
  const move = (e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    const to = (rr: number, cc: number) => gridRef.current?.querySelector<HTMLInputElement>(`[data-cell="${rr}:${cc}"]`)?.focus();
    if (e.key === 'Enter') (e.preventDefault(), e.currentTarget.blur(), to(r + (e.shiftKey ? -1 : 1), c));
    else if (e.key === 'ArrowDown') (e.preventDefault(), to(r + 1, c));
    else if (e.key === 'ArrowUp') (e.preventDefault(), to(r - 1, c));
  };

  return (
    <>
      <header className="dx-head">
        <input className="dx-title" value={source.name} onChange={(e) => onChange({ ...source, name: e.target.value }, `name:${source.id}`)} aria-label="데이터 이름" data-testid="source-name" />
        <div className="dx-head-meta">
          <span>
            {source.rows.length}행 · {cols.length}열{source.origin ? ` · ${source.origin}` : ''}
          </span>
          {linked.length ? (
            <span className="dx-links">
              연결된 위젯
              {linked.map((w) => (
                <button key={w.id} onClick={() => onGoWidget(w.id)}>
                  {w.title}
                </button>
              ))}
            </span>
          ) : (
            <span className="dx-links">아직 연결된 위젯이 없습니다 — ‘위젯으로 만들기’로 바로 추가할 수 있습니다</span>
          )}
        </div>
        <div className="dx-head-actions">
          <button className={`ds-btn${suggest ? ' on' : ' primary'}`} onClick={() => setSuggest(!suggest)} aria-expanded={suggest} data-testid="suggest-widgets">
            위젯으로 만들기
          </button>
          <button className="ds-btn" onClick={onReplaceFile} data-testid="replace-file">
            파일로 교체
          </button>
          <button className="ds-btn" onClick={onReplacePaste} data-testid="replace-paste">
            붙여넣어 교체
          </button>
          {confirmDel ? (
            <button className="ds-btn danger" onClick={onDelete} onBlur={() => setConfirmDel(false)} autoFocus data-testid="confirm-delete-source">
              연결된 위젯은 지금 값으로 남깁니다 · 삭제
            </button>
          ) : (
            <button className="ds-btn" onClick={() => setConfirmDel(true)} data-testid="delete-source">
              삭제
            </button>
          )}
        </div>
      </header>
      {suggest ? <WidgetSuggest source={source} onDone={() => setSuggest(false)} /> : null}

      <div className={`dx-issues ${issues.invalid ? 'bad' : issues.missing ? 'miss' : 'ok'}`} data-testid="source-issues" role={issues.invalid ? 'alert' : 'status'}>
        {issues.invalid || issues.missing ? (
          <>
            {issues.invalid ? <b>해석하지 못한 값 {issues.invalid}개</b> : null}
            {issues.missing ? <b>빈 값 {issues.missing}개</b> : null}
            <span>붉은 칸은 열 유형과 맞지 않아 계산에서 빠집니다. 값을 고치거나 열 유형을 바꾸세요.</span>
            <button onClick={goIssue} data-testid="next-issue">
              다음 칸으로 →
            </button>
          </>
        ) : (
          <span>모든 값이 열 유형과 맞습니다 · 고치는 즉시 연결된 위젯에 반영됩니다 (⌘Z로 되돌리기)</span>
        )}
      </div>

      <div className="dx-grid-wrap" ref={gridRef}>
        <table className="dx-grid" data-testid="data-grid">
          <thead>
            <tr>
              <th className="rn" />
              {cols.map((c, i) => (
                <th key={c.key}>
                  <div className="dx-colhead">
                    <input value={c.name} onChange={(e) => setColumn(i, { name: e.target.value })} aria-label={`${i + 1}열 이름`} data-testid={`col-name-${i}`} />
                    <button className="x" onClick={() => delCol(i)} aria-label={`${c.name} 열 삭제`} title="열 삭제">
                      ×
                    </button>
                  </div>
                  <select value={c.type} onChange={(e) => setColumn(i, { type: e.target.value as ColumnType })} aria-label={`${c.name} 유형`} data-testid={`col-type-${i}`}>
                    {COLUMN_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </th>
              ))}
              <th className="add">
                <button onClick={addCol} aria-label="열 추가" data-testid="add-col">
                  + 열
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {source.rows.slice(0, MAX_ROWS).map((row, r) => (
              <tr key={r}>
                <td className="rn">
                  <span>{r + 1}</span>
                  <button onClick={() => delRow(r)} aria-label={`${r + 1}행 삭제`} title="행 삭제">
                    ×
                  </button>
                </td>
                {cols.map((col, c) => {
                  const v = row[c] ?? null;
                  const iss = cellIssue(v, col.type);
                  return (
                    <td key={col.key} data-issue={iss ?? undefined} data-type={col.type}>
                      <CellInput
                        value={v}
                        type={col.type}
                        cellKey={`${r}:${c}`}
                        onCommit={(s) => setCell(r, c, s)}
                        onPasteBlock={(t) => pasteBlock(r, c, t)}
                        onKeyDown={(e) => move(e, r, c)}
                        title={iss === 'invalid' ? `‘${v}’은(는) ${COLUMN_TYPES.find((t) => t.id === col.type)?.label} 값이 아닙니다` : iss === 'missing' ? '빈 값' : undefined}
                      />
                    </td>
                  );
                })}
                <td />
              </tr>
            ))}
          </tbody>
        </table>
        {source.rows.length > MAX_ROWS ? <p className="dx-more">{source.rows.length}행 중 {MAX_ROWS}행만 표시 — 위젯 계산에는 전체가 쓰입니다</p> : null}
        <button className="dx-addrow" onClick={addRow} data-testid="add-row">
          + 행 추가
        </button>
      </div>
    </>
  );
}

/** 편집 중에는 원래 값, 보고 있을 때는 천 단위 구분 */
const display = (v: Cell, type: ColumnType, pretty = false) => {
  if (v === null) return '';
  if (typeof v !== 'number') return v;
  const s = pretty ? v.toLocaleString('ko-KR', { maximumFractionDigits: 6 }) : String(v);
  return type === 'percent' ? `${s}%` : s;
};

function CellInput({
  value,
  type,
  cellKey,
  onCommit,
  onPasteBlock,
  onKeyDown,
  title,
}: {
  value: Cell;
  type: ColumnType;
  cellKey: string;
  onCommit(s: string): void;
  onPasteBlock(t: string): void;
  onKeyDown(e: React.KeyboardEvent<HTMLInputElement>): void;
  title?: string;
}) {
  const ext = display(value, type);
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      data-cell={cellKey}
      value={draft ?? display(value, type, true)}
      title={title}
      inputMode={type === 'text' || type === 'date' ? 'text' : 'decimal'}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== ext && draft !== display(value, type, true)) onCommit(draft);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') (e.stopPropagation(), setDraft(null), e.currentTarget.blur());
        else onKeyDown(e);
      }}
      onPaste={(e) => {
        const t = e.clipboardData.getData('text/plain');
        if (/[\t\n]/.test(t.trim())) {
          e.preventDefault();
          setDraft(null);
          onPasteBlock(t);
        }
      }}
    />
  );
}


/**
 * 데이터 → 위젯 구성 제안. 데이터 구조(시간 순서·항목 비교·비율·목표 대비·증감)를 보고 고른 위젯을
 * 이유와 함께 보여 주고, 사용자가 종류를 바꾸거나 빼고 넣을 수 있다. 추가하면 모두 이 표에 연결된다.
 * 공간이 모자라면 하나도 넣지 않고 몇 개까지 들어가는지 알려 준다.
 */
function WidgetSuggest({ source, onDone }: { source: DataSource; onDone: () => void }) {
  const init = useMemo(() => suggestWidgets(source), [source]);
  const types = useMemo(() => suggestionTypes(source), [source]);
  const [items, setItems] = useState<WidgetSuggestion[]>(init.items);
  const [msg, setMsg] = useState<string | null>(null);
  const chosen = items.filter((i) => i.selected);
  const change = (k: number, patch: Partial<WidgetSuggestion>) => setItems(items.map((it, i) => (i === k ? { ...it, ...patch } : it)));
  const add = () => {
    const st = useProjectStore.getState();
    const r = st.addFromData(chosen.map(({ type, title, binding, currencyUnit }) => ({ type, title, binding, currencyUnit })));
    if (!r.ok) {
      setMsg(r.fits ? `캔버스에 ${chosen.length}개를 모두 넣을 공간이 없습니다. ${r.fits}개까지 들어갑니다 — 선택을 줄이거나 기존 위젯을 정리해 주세요.` : '캔버스에 더 넣을 공간이 없습니다. 기존 위젯을 정리하거나 캔버스 크기를 키워 주세요.');
      return;
    }
    st.notify(`${chosen.length}개 위젯을 추가하고 이 데이터에 연결했습니다.`);
    onDone();
    st.closeDataStudio();
  };
  return (
    <section className="dx-suggest" data-testid="widget-suggest" aria-label="데이터로 만들 위젯">
      {init.reason ? <p className="dx-suggest-empty">{init.reason}</p> : null}
      <ul>
        {items.map((it, k) => (
          <li key={k} className={it.selected ? 'on' : undefined} data-testid={`suggest-${k}`}>
            <input type="checkbox" checked={it.selected} onChange={(e) => change(k, { selected: e.target.checked })} aria-label={`${it.title} 추가`} data-testid={`suggest-check-${k}`} />
            <select value={it.type} onChange={(e) => change(k, { ...suggestionFor(source, e.target.value as WidgetSuggestion['type']), selected: true })} aria-label="위젯 종류" data-testid={`suggest-type-${k}`}>
              {types.map((t) => (
                <option key={t} value={t}>
                  {WIDGET_REGISTRY[t].label}
                </option>
              ))}
            </select>
            <div>
              <b>{it.title}</b>
              {it.reason ? <span>{it.reason}</span> : null}
            </div>
          </li>
        ))}
      </ul>
      {msg ? (
        <p className="dx-suggest-warn" role="alert" data-testid="suggest-warn">
          {msg}
        </p>
      ) : null}
      <footer>
        <span>추가한 위젯은 자동으로 빈 자리에 배치되고, 표를 고치면 함께 바뀝니다.</span>
        <button className="ds-btn primary" disabled={!chosen.length} onClick={add} data-testid="suggest-add">
          {chosen.length}개 추가
        </button>
      </footer>
    </section>
  );
}
