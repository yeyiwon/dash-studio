'use client';
// 위젯 ↔ 데이터 소스 연결. 연결해도 위치·크기·디자인은 바뀌지 않는다.
import type { Aggregate, DataBinding, DataFilter, DataSource, WidgetInstance } from '@/shared-types';
const NO_SOURCES: DataSource[] = [];
import { useProjectStore } from '@/project-store/store';
import { AGGREGATES, BINDABLE, MULTI_Y, crowdedness, groupRows, sourceFromWidget } from '@/data-engine';
import { Field } from './fields';
import { recommendVisuals, unitFor, unitReadable } from '@/data-engine/recommend';
import { WIDGET_REGISTRY } from '@/widgets/registry';

/** 연결되면 소스에서 계산되어 직접 입력을 숨기는 필드 */
export const BOUND_FIELDS = new Set(['items', 'value', 'previous', 'series', 'segments', 'matrix', 'table', 'kind', 'percent', 'current']);

const OPS: { id: DataFilter['op']; label: string }[] = [
  { id: 'eq', label: '같음' },
  { id: 'neq', label: '다름' },
  { id: 'contains', label: '포함' },
  { id: 'gt', label: '보다 큼' },
  { id: 'lt', label: '보다 작음' },
];

export function BindingPanel({ widget, width }: { widget: WidgetInstance; width: number }) {
  const sources = useProjectStore((s) => s.project.dataSources ?? NO_SOURCES);
  const { setBinding, upsertSource, openDataStudio, setPlacement } = useProjectStore.getState();
  if (!BINDABLE.includes(widget.type)) return null;
  const b = widget.binding ?? null;
  const src = b ? sources.find((s) => s.id === b.sourceId) : undefined;
  const multi = MULTI_Y.includes(widget.type);
  const key = (k: string) => `${widget.id}:bind:${k}`;
  const set = (patch: Partial<DataBinding>, k?: string) => b && setBinding(widget.id, { ...b, ...patch }, k ? key(k) : undefined);

  const connect = (sourceId: string) => {
    if (!sourceId) return setBinding(widget.id, null);
    if (sourceId === '__new') {
      // 지금 위젯의 값을 표로 옮겨 시작 → 화면이 바뀌지 않는다
      const s = sourceFromWidget(widget);
      if (!s) return openDataStudio();
      upsertSource(s);
      return setBinding(widget.id, { sourceId: s.id, x: s.columns[0].key, y: s.columns.slice(1, multi || widget.type === 'variance' ? undefined : 2).map((c) => c.key), agg: 'sum' });
    }
    const s = sources.find((x) => x.id === sourceId)!;
    const text = s.columns.find((c) => c.type === 'text' || c.type === 'date');
    const nums = s.columns.filter((c) => c.type !== 'text' && c.type !== 'date');
    const nb: DataBinding = { sourceId, x: text?.key ?? null, y: (nums.length ? nums : s.columns).slice(0, multi ? 3 : widget.type === 'variance' ? 2 : 1).map((c) => c.key), agg: 'sum' };
    setBinding(widget.id, nb, key('connect'));
    // 지금 단위로는 값이 거의 0으로 보일 때만(예: 158원 → 0.0억) 값 크기에 맞는 단위로 — 같은 실행 취소 단위
    const unit = unitFor(s, nb);
    if (!unitReadable(s, nb, widget.style.currencyUnit) && unit !== widget.style.currencyUnit) useProjectStore.getState().updateWidget(widget.id, { style: { ...widget.style, currencyUnit: unit } }, key('connect'));
  };

  const crowd = b && src ? crowdedness(widget, sources, width) : null;
  const g = b && src ? groupRows(src, b) : null;

  return (
    <div className="ds-bind" data-testid="binding-panel" data-bound={!!src || undefined}>
      <Field label="데이터 연결">
        <div className="ds-bind-row">
          <select className="ds-input" value={src ? src.id : ''} onChange={(e) => connect(e.target.value)} data-testid="bind-source">
            <option value="">직접 입력</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.rows.length}행
              </option>
            ))}
            <option value="__new">+ 지금 값으로 새 데이터 만들기</option>
          </select>
          <button className="ds-btn" onClick={() => openDataStudio(src?.id ?? null)} data-testid="bind-open-studio">
            표 편집
          </button>
        </div>
        <p className="ds-bind-note">{src ? '이 표를 고치면 연결된 위젯이 함께 바뀝니다 · 위치·크기·디자인은 그대로' : '직접 입력 중 · 데이터를 고르면 표에서 값을 가져옵니다'}</p>
      </Field>
      {b && !src ? <p className="ds-bind-warn">연결된 데이터가 없습니다. 마지막 값을 보여주고 있습니다.</p> : null}
      {b && src ? (
        <>
          <Field label="항목 (가로축·라벨)">
            <select className="ds-input" value={b.x ?? ''} onChange={(e) => set({ x: e.target.value || null })} data-testid="bind-x">
              <option value="">없음 · 전체를 하나로</option>
              {src.columns.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={widget.type === 'variance' ? '실적 · 비교 값 열' : multi ? '값 (여러 개 = 계열)' : '값'}>
            {widget.type === 'variance' ? (
              <div className="ds-bind-grid">
                {[0, 1].map((k) => (
                  <select key={k} className="ds-input" aria-label={k ? '비교 값 열' : '실적 열'} value={b.y[k] ?? ''} onChange={(e) => set({ y: k ? [b.y[0], e.target.value] : [e.target.value, ...b.y.slice(1)] })} data-testid={`bind-v${k}`}>
                    <option value="">{k ? '비교 값 없음' : '선택'}</option>
                    {src.columns.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ))}
              </div>
            ) : multi ? (
              <div className="ds-bind-checks">
                {src.columns
                  .filter((c) => c.key !== b.x)
                  .map((c) => (
                    <label key={c.key}>
                      <input
                        type="checkbox"
                        checked={b.y.includes(c.key)}
                        onChange={(e) => set({ y: e.target.checked ? [...b.y, c.key] : b.y.filter((k) => k !== c.key) })}
                        data-testid={`bind-y-${c.key}`}
                      />
                      {c.name}
                    </label>
                  ))}
              </div>
            ) : (
              <select className="ds-input" value={b.y[0] ?? ''} onChange={(e) => set({ y: [e.target.value] })} data-testid="bind-y">
                {src.columns.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {widget.type !== 'table' ? (
            <Field label="같은 항목끼리">
              <select className="ds-input" value={b.agg} onChange={(e) => set({ agg: e.target.value as Aggregate })} data-testid="bind-agg">
                {AGGREGATES.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id === 'none' ? '마지막 값' : a.label}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field label="필터">
            <div className="ds-bind-filter">
              <select className="ds-input" value={b.filter?.col ?? ''} onChange={(e) => set({ filter: e.target.value ? { col: e.target.value, op: b.filter?.op ?? 'eq', value: b.filter?.value ?? '' } : null })} data-testid="bind-filter-col">
                <option value="">없음</option>
                {src.columns.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name}
                  </option>
                ))}
              </select>
              {b.filter ? (
                <>
                  <select className="ds-input" value={b.filter.op} onChange={(e) => set({ filter: { ...b.filter!, op: e.target.value as DataFilter['op'] } })}>
                    {OPS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <input className="ds-input" value={b.filter.value} onChange={(e) => set({ filter: { ...b.filter!, value: e.target.value } }, 'filter')} placeholder="값" data-testid="bind-filter-value" />
                </>
              ) : null}
            </div>
          </Field>
          <div className="ds-bind-grid">
            <Field label="소수점">
              <select className="ds-input" value={b.decimals ?? ''} onChange={(e) => set({ decimals: e.target.value === '' ? null : Number(e.target.value) })} data-testid="bind-decimals">
                <option value="">자동</option>
                {[0, 1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {n}자리
                  </option>
                ))}
              </select>
            </Field>
            {widget.type === 'gauge' || widget.type === 'progress' ? (
              <Field label="목표값">
                <input className="ds-input" inputMode="decimal" value={b.target ?? ''} onChange={(e) => set({ target: e.target.value === '' ? null : Number(e.target.value) || null }, 'target')} placeholder={widget.type === 'gauge' ? '없으면 값=%' : '두 번째 값 열'} data-testid="bind-target" />
              </Field>
            ) : (
              <Field label="표시 항목">
                <select className="ds-input" value={b.limit ?? ''} onChange={(e) => set({ limit: e.target.value === '' ? null : Number(e.target.value) })} data-testid="bind-limit">
                  <option value="">전체</option>
                  {[3, 5, 6, 8, 12, 24].map((n) => (
                    <option key={n} value={n}>
                      최근 {n}개
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>
          {g && g.skipped ? <p className="ds-bind-warn">해석하지 못한 값 {g.skipped}개를 계산에서 뺐습니다 · 표에서 붉은 칸을 확인하세요</p> : null}
          {crowd && crowd.count > crowd.comfortable && !b.limit ? (
            <div className="ds-bind-crowd" role="status" data-testid="bind-crowd">
              항목 {crowd.count}개는 이 크기에서 읽기 어렵습니다 (약 {crowd.comfortable}개 권장).
              <div>
                <button onClick={() => set({ limit: crowd.comfortable })} data-testid="bind-crowd-limit">
                  최근 {crowd.comfortable}개만
                </button>
                <button onClick={() => setPlacement(widget.id, { size: 'wide', span: null })}>넓게 키우기</button>
              </div>
            </div>
          ) : null}
          <VisualAdvice widget={widget} src={src} binding={b} />
          <button className="ds-bind-unlink" onClick={() => setBinding(widget.id, null)} data-testid="bind-unlink">
            연결 끊기 (지금 값은 그대로 남김)
          </button>
        </>
      ) : null}
    </div>
  );
}

/** 데이터 구조에 맞는 그래프 추천 — 이유와 함께. 바꾸면 데이터 연결은 그대로 유지된다 */
function VisualAdvice({ widget, src, binding }: { widget: WidgetInstance; src: DataSource; binding: DataBinding }) {
  const { recs, reason } = recommendVisuals(src, binding);
  const top = recs.slice(0, 3);
  const fits = recs.find((r) => r.type === widget.type);
  return (
    <div className="ds-advice" data-testid="visual-advice">
      <b>이 데이터에 맞는 그래프</b>
      {reason ? <p>{reason}</p> : null}
      {top.map((r) => (
        <button
          key={r.type}
          aria-pressed={r.type === widget.type}
          disabled={r.type === widget.type}
          onClick={() => useProjectStore.getState().replaceType(widget.id, r.type)}
          data-testid={`advice-${r.type}`}
        >
          <strong>{WIDGET_REGISTRY[r.type].label}</strong>
          <span>{r.reason}</span>
        </button>
      ))}
      {!fits && top.length ? <p className="warn">지금 그래프는 이 데이터 구조와 잘 맞지 않습니다.</p> : null}
    </div>
  );
}
