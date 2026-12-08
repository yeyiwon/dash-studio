'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useProjectStore } from '@/project-store/store';
import type { ColorKey, CurrencyUnit, Importance, SeriesPoint, ValueKind, WidgetInstance } from '@/shared-types';
import type { MaterialId } from '@/shared-types';
import { getDefinition, WIDGET_REGISTRY } from '@/widgets/registry';
import { CURRENCY_UNIT_OPTIONS, unitDivisor, unitLabel } from '@/widgets/format';
import { BACKGROUNDS, DENSITIES, EDIT_CANVASES, NUMBER_WEIGHT, STYLE_PRESETS, currentStyle, pearlReport } from '@/theme-engine';
import { ACCENTS, COLLECTIONS, MATERIALS } from '@/design-system';
import { FinRowsEditor, KpiItemsEditor } from './fields';
import { AdvancedSettings, DepthPicker, MaterialPicker, applyLook, useLooks } from './StyleTools';
import { supportsDepth } from '@/widgets/dimensional';
import type { DashboardStyle } from '@/shared-types';
import { ChecklistEditor, InsightEditor, StatusEditor, VarianceEditor, WaterfallEditor, Field, ImageField, MatrixEditor, NumberInput, SeriesEditor, TextTableEditor } from './fields';
import { IconPanelRight, IconTrash } from './icons';
import { LAYOUT_LABEL } from './Toolbar';
import { SIZE_CLASS, SIZE_CLASS_ORDER } from '@/widgets/meta';
import { resolveView } from '@/canvas';
import { BindingPanel, BOUND_FIELDS } from './BindingPanel';
import { VariantPicker } from './VariantPicker';


function WidgetInspector({ widget }: { widget: WidgetInstance }) {
  // 맥락 도구막대의 '데이터 수정' → 데이터 영역으로 스크롤하고 첫 입력칸에 포커스
  const dataRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const go = () => {
      dataRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // 데이터 연결 선택칸이 아니라 실제 값 입력칸에 바로 들어간다
      (dataRef.current?.querySelector<HTMLElement>('input:not([type=checkbox]):not([type=color]), textarea') ?? dataRef.current?.querySelector<HTMLElement>('select'))?.focus({ preventScroll: true });
      dataRef.current?.animate([{ background: 'rgba(63,132,236,0.12)' }, { background: 'transparent' }], { duration: 900 });
    };
    window.addEventListener('ds:focus-data', go);
    return () => window.removeEventListener('ds:focus-data', go);
  }, []);
  const def = getDefinition(widget.type);
  const { updateWidget, updateWidgetData, removeWidget, setPlacement, togglePin } = useProjectStore.getState();
  const data = widget.data as unknown as Record<string, unknown>;
  const kind = (data.kind as ValueKind | undefined) ?? 'count';
  const div = unitDivisor(kind, widget.style.currencyUnit);
  const unitHint = kind === 'currency' ? `${unitLabel(kind, widget.style.currencyUnit)} 단위로 입력` : undefined;
  const key = (k: string) => `${widget.id}:${k}`;
  const widgetWidth = useProjectStore((s) => {
    const it = s.project.layout.items.find((i) => i.widgetId === widget.id);
    const view = resolveView(s.project, 'edit');
    return it ? (it.w / s.project.layout.grid.cols) * view.canvas.width : 600;
  });

  return (
    <>
      <div className="ds-section">
        <h3>{def.label}</h3>
        <Field label="위젯 제목">
          <input className="ds-input" value={widget.title} onChange={(e) => updateWidget(widget.id, { title: e.target.value }, key('title'))} data-testid="insp-title" />
        </Field>
        <Field label="중요도" hint="자동 배치 우선순위">
          <div className="ds-seg full">
            {([1, 2, 3] as Importance[]).map((n) => (
              <button key={n} aria-pressed={widget.importance === n} onClick={() => updateWidget(widget.id, { importance: n })} data-testid={`importance-${n}`}>
                {['낮음', '보통', '높음'][n - 1]}
              </button>
            ))}
          </div>
        </Field>
        <Field label="크기" hint={widget.placement?.span ? '캔버스에서 직접 조절함' : '자동 배치가 존중하는 희망 크기'}>
          <div className="ds-seg full">
            {SIZE_CLASS_ORDER.map((s) => (
              <button
                key={s}
                aria-pressed={(widget.placement?.size ?? 'auto') === s && !widget.placement?.span}
                onClick={() => setPlacement(widget.id, { size: s, span: null })}
                data-testid={`size-${s}`}
              >
                {SIZE_CLASS[s].label}
              </button>
            ))}
          </div>
        </Field>
        <label className="ds-check">
          <span>현재 위치에 고정</span>
          <input type="checkbox" checked={!!widget.placement?.pin} onChange={() => togglePin(widget.id)} data-testid="insp-pin" />
        </label>
        <label className="ds-check">
          <span>크기 고정 (자동 배치에서도 유지)</span>
          <input type="checkbox" checked={!!widget.placement?.lockSize} onChange={() => setPlacement(widget.id, { lockSize: !widget.placement?.lockSize })} data-testid="insp-lock-size" />
        </label>
      </div>

      <div className="ds-section">
        <h3>디자인</h3>
        <Field label="그래프 디자인" hint={`${def.variants.length}종 · 가리키면 캔버스에서 미리보기`}>
          <VariantPicker widget={widget} />
        </Field>
        {supportsDepth(widget) ? (
          <Field label="입체 표현" hint="같은 모양·같은 데이터">
            <DepthPicker widget={widget} ids={[widget.id]} />
          </Field>
        ) : null}
        <Looks widget={widget} />
        <Field label="표면 재질" hint="그래프·데이터는 그대로">
          <MaterialPicker widget={widget} ids={[widget.id]} />
          <button className="ds-btn" style={{ width: '100%', marginTop: 6 }} onClick={() => useProjectStore.getState().setCanvasMaterial(widget.style.material && widget.style.material !== 'auto' ? widget.style.material : 'auto', true)} data-testid="material-apply-all">
            이 재질을 모든 위젯에 적용
          </button>
        </Field>
        <Field label="강조색">
          <div className="ds-swatches wrap">
            {ACCENTS.map((c) => (
              <button
                key={c.key}
                aria-label={c.label}
                title={c.label}
                aria-pressed={widget.style.color === c.key}
                style={{ background: pearlReport.palette[c.key].solid }}
                onClick={() => updateWidget(widget.id, { style: { ...widget.style, color: c.key } })}
                data-testid={`color-${c.key}`}
              />
            ))}
          </div>
        </Field>
        <Field label="위젯 디자인 (컬렉션)" hint="글꼴·제목·그래프 모양 · 재질은 유지">
          <div className="ds-collections">
            {[{ id: 'auto' as const, label: '캔버스 기본' }, ...COLLECTIONS].map((c) => (
              <button
                key={c.id}
                aria-pressed={(widget.style.design ?? 'auto') === c.id}
                onMouseEnter={() => useProjectStore.getState().setPreview({ ids: [widget.id], patch: { style: { design: c.id } } })}
                onMouseLeave={() => useProjectStore.getState().setPreview(null)}
                onClick={() => useProjectStore.getState().applyStyle([widget.id], { style: { design: c.id } })}
                data-testid={`design-${c.id}`}
                className={`c-${c.id}`}
              >
                <i />
                {c.label}
              </button>
            ))}
          </div>
        </Field>
        <label className="ds-check">
          <span>디자인 고정 (전체 테마를 바꿔도 유지)</span>
          <input type="checkbox" checked={!!widget.style.locked} onChange={() => updateWidget(widget.id, { style: { ...widget.style, locked: !widget.style.locked } })} data-testid="insp-style-lock" />
        </label>
        <div className="ds-row2">
          <button className="ds-btn" onClick={() => useProjectStore.getState().copyStyle(widget.id)} data-testid="insp-copy-style">
            스타일 복사
          </button>
          <button className="ds-btn" onClick={() => useProjectStore.getState().resetStyle([widget.id])} data-testid="insp-reset-style">
            디자인 초기화
          </button>
        </div>
        <AdvancedSettings widget={widget} ids={[widget.id]} />
        <button className="ds-btn ghost" style={{ width: '100%' }} onClick={() => window.dispatchEvent(new CustomEvent('ds:open-gallery', { detail: { type: widget.type, replace: widget.id } }))} data-testid="open-replace">
          갤러리에서 다른 위젯으로 교체
        </button>
        {def.usesCurrency && kind === 'currency' ? (
          <Field label="표시 단위">
            <select
              className="ds-input"
              value={widget.style.currencyUnit}
              onChange={(e) => updateWidget(widget.id, { style: { ...widget.style, currencyUnit: e.target.value as CurrencyUnit } })}
              data-testid="insp-unit"
            >
              {CURRENCY_UNIT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
      </div>

      <div className="ds-section" id="insp-data" ref={dataRef}>
        <h3>데이터</h3>
        <BindingPanel widget={widget} width={widgetWidth} />
        {def.fields.filter((f) => !f.only || f.only.includes(widget.variant)).map((f) => {
          const v = data[f.key];
          // 데이터 소스에서 계산되는 값은 직접 입력을 숨긴다
          if (widget.binding && BOUND_FIELDS.has(f.key)) return null;
          if (widget.binding && widget.type === 'progress' && f.key === 'target' && widget.binding.target) return null;
          if (f.kind === 'select')
            return (
              <Field key={f.key} label={f.label}>
                <select className="ds-input" value={String(v ?? f.options![0].value)} onChange={(e) => updateWidgetData(widget.id, { [f.key]: e.target.value })} data-testid={`field-${f.key}`}>
                  {f.options!.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </Field>
            );
          if (f.kind === 'text')
            return (
              <Field key={f.key} label={f.label}>
                <input className="ds-input" value={String(v ?? '')} onChange={(e) => updateWidgetData(widget.id, { [f.key]: e.target.value }, key(f.key))} data-testid={`field-${f.key}`} />
              </Field>
            );
          if (f.kind === 'series')
            return (
              <Field key={f.key} label={f.label} hint={unitHint}>
                <SeriesEditor
                  series={v as SeriesPoint[]}
                  divisor={div}
                  testId={`field-${f.key}`}
                  onChange={(next, k) => updateWidgetData(widget.id, { [f.key]: next }, key(`${f.key}:${k}`))}
                />
              </Field>
            );
          if (f.kind === 'matrix')
            return (
              <Field key={f.key} label={f.label} hint={unitHint}>
                <MatrixEditor
                  columns={data.columns as string[]}
                  rows={data.rows as { label: string; values: number[] }[]}
                  divisor={div}
                  testId="field-matrix"
                  onChange={(next, k) => updateWidgetData(widget.id, next, key(`matrix:${k}`))}
                />
              </Field>
            );
          if (f.kind === 'texttable')
            return (
              <Field key={f.key} label={f.label}>
                <TextTableEditor
                  columns={data.columns as string[]}
                  rows={data.rows as string[][]}
                  fixedColumns={widget.type === 'timeline'}
                  testId="field-table"
                  onChange={(next, k) => updateWidgetData(widget.id, next, key(`table:${k}`))}
                />
              </Field>
            );
          if (f.kind === 'variance')
            return (
              <Field key={f.key} label={f.label} hint={unitHint}>
                <VarianceEditor items={v as never} divisor={div} planLabel={String(data.planLabel ?? '')} testId="field-variance" onChange={(next, k) => updateWidgetData(widget.id, { items: next }, key(`v:${k}`))} />
              </Field>
            );
          if (f.kind === 'finrows')
            return (
              <Field key={f.key} label={f.label} hint={unitHint}>
                <FinRowsEditor rows={v as never} divisor={div} planLabel={String(data.planLabel ?? '')} testId="field-finrows" onChange={(next, k) => updateWidgetData(widget.id, { rows: next }, key(`f:${k}`))} />
              </Field>
            );
          if (f.kind === 'kpiitems')
            return (
              <Field key={f.key} label={f.label} hint="금액은 표시 단위 기준으로 입력">
                <KpiItemsEditor items={v as never} unit={widget.style.currencyUnit} testId="field-kpiitems" onChange={(next, k) => updateWidgetData(widget.id, { items: next }, key(`k:${k}`))} />
              </Field>
            );
          if (f.kind === 'waterfall')
            return (
              <Field key={f.key} label={f.label} hint={unitHint}>
                <WaterfallEditor items={v as never} divisor={div} testId="field-waterfall" onChange={(next, k) => updateWidgetData(widget.id, { items: next }, key(`w:${k}`))} />
              </Field>
            );
          if (f.kind === 'status')
            return (
              <Field key={f.key} label={f.label}>
                <StatusEditor items={v as never} testId="field-status" onChange={(next, k) => updateWidgetData(widget.id, { items: next }, key(`s:${k}`))} />
              </Field>
            );
          if (f.kind === 'insights')
            return (
              <Field key={f.key} label={f.label}>
                <InsightEditor items={v as never} testId="field-insights" onChange={(next, k) => updateWidgetData(widget.id, { items: next }, key(`i:${k}`))} />
              </Field>
            );
          if (f.kind === 'checklist')
            return (
              <Field key={f.key} label={f.label}>
                <ChecklistEditor items={v as { text: string; done: boolean }[]} testId="field-items" onChange={(next, k) => updateWidgetData(widget.id, { [f.key]: next }, key(`items:${k}`))} />
              </Field>
            );
          if (f.kind === 'longtext')
            return (
              <Field key={f.key} label={f.label}>
                <textarea className="ds-input" rows={5} style={{ height: 'auto', paddingTop: 8, resize: 'vertical' }} value={String(v ?? '')} onChange={(e) => updateWidgetData(widget.id, { [f.key]: e.target.value }, key(f.key))} data-testid={`field-${f.key}`} />
              </Field>
            );
          if (f.kind === 'model')
            return <ModelField key={f.key} widget={widget as WidgetInstance<'object3d'>} hint={f.hint} onChange={(patch, k) => updateWidgetData(widget.id, patch, k ? key(k) : undefined)} />;
          if (f.kind === 'image')
            return (
              <Field key={f.key} label={f.label} hint={f.hint}>
                <ImageField value={String(v ?? '')} onChange={(src) => updateWidgetData(widget.id, { [f.key]: src })} testId={`field-${f.key}`} />
              </Field>
            );
          if (f.kind === 'boolean')
            return (
              <label key={f.key} className="ds-check">
                <span>{f.label}</span>
                <input type="checkbox" checked={!!v} onChange={(e) => updateWidgetData(widget.id, { [f.key]: e.target.checked })} data-testid={`field-${f.key}`} />
              </label>
            );
          // 금액 필드(KPI value/previous)는 표시 단위로 입력받는다. 진행률·수량 필드는 원래 값 그대로.
          const fieldDiv = widget.type === 'kpi' && (f.key === 'value' || f.key === 'previous') ? div : 1;
          return (
            <Field key={f.key} label={f.label} hint={fieldDiv !== 1 ? unitHint : f.hint}>
              <NumberInput
                value={v as number | null}
                divisor={fieldDiv}
                nullable={f.kind === 'nullableNumber'}
                label={f.label}
                testId={`field-${f.key}`}
                onCommit={(n) => updateWidgetData(widget.id, { [f.key]: n }, key(f.key))}
              />
            </Field>
          );
        })}
      </div>

      <div className="ds-section">
        <button className="ds-btn danger" style={{ width: '100%' }} onClick={() => removeWidget(widget.id)} data-testid="insp-delete">
          <IconTrash /> 위젯 삭제
        </button>
      </div>
    </>
  );
}

function Looks({ widget }: { widget: WidgetInstance }) {
  const { recent, favs, toggleFav, isFav } = useLooks(widget.type);
  const fav = isFav(widget);
  const name = (l: { variant: string; material?: string }) => `${getDefinition(widget.type).variants.find((v) => v.id === l.variant)?.label ?? l.variant}${l.material && l.material !== 'auto' ? ' · ' + l.material : ''}`;
  const list = [...favs.map((l) => ({ l, f: true })), ...recent.filter((r) => !favs.some((f) => JSON.stringify(f) === JSON.stringify(r))).slice(0, 4).map((l) => ({ l, f: false }))];
  return (
    <Field label="즐겨찾기·최근 디자인">
      <div className="ds-looks">
        <button aria-pressed={fav} onClick={() => toggleFav(widget)} data-testid="fav-toggle" title="지금 디자인을 즐겨찾기">
          {fav ? '★ 즐겨찾기됨' : '☆ 지금 디자인 저장'}
        </button>
        {list.map(({ l, f }, i) => (
          <button key={i} onClick={() => applyLook([widget.id], l)} data-testid={f ? 'fav-look' : 'recent-look'}>
            {f ? '★ ' : ''}
            {name(l)}
          </button>
        ))}
      </div>
    </Field>
  );
}

function MultiInspector({ ids }: { ids: string[] }) {
  const all = useProjectStore((s) => s.project.widgets);
  const widgets = useMemo(() => all.filter((w) => ids.includes(w.id)), [all, ids]);
  const clip = useProjectStore((s) => s.styleClipboard);
  const st = useProjectStore.getState();
  if (!widgets.length) return null;
  const first = widgets[0];
  const sameType = widgets.every((w) => w.type === first.type);
  return (
    <div className="ds-section" data-testid="multi-inspector">
      <h3>위젯 {widgets.length}개 선택</h3>
      <p className="ds-hint">여기서 바꾸는 디자인은 선택한 위젯 모두에 한 번에 적용되고, 실행 취소도 한 번이면 됩니다. Shift·{typeof navigator !== 'undefined' && /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'} 클릭으로 더하거나 뺍니다.</p>
      {sameType ? (
        <Field label="그래프 디자인">
          <VariantPicker widget={first} ids={ids} />
        </Field>
      ) : null}
      <Field label="표면 재질">
        <MaterialPicker widget={first} ids={ids} />
      </Field>
      <Field label="강조색">
        <div className="ds-swatches wrap">
          {ACCENTS.map((c) => (
            <button key={c.key} aria-label={c.label} title={c.label} style={{ background: pearlReport.palette[c.key].solid }} onClick={() => st.applyStyle(ids, { style: { color: c.key } })} data-testid={`multi-color-${c.key}`} />
          ))}
        </div>
      </Field>
      <Field label="위젯 디자인 (컬렉션)">
        <div className="ds-collections">
          {COLLECTIONS.map((c) => (
            <button key={c.id} onClick={() => st.applyStyle(ids, { style: { design: c.id } })} className={`c-${c.id}`} data-testid={`multi-design-${c.id}`}>
              <i />
              {c.label}
            </button>
          ))}
        </div>
      </Field>
      <div className="ds-row2">
        <button className="ds-btn" disabled={!clip} onClick={() => st.pasteStyle(ids)} data-testid="multi-paste">
          스타일 붙여넣기
        </button>
        <button className="ds-btn" onClick={() => st.resetStyle(ids)} data-testid="multi-reset">
          디자인 초기화
        </button>
      </div>
    </div>
  );
}

function DashboardInspector() {
  const project = useProjectStore((s) => s.project);
  const { updateDashboard, select } = useProjectStore.getState();
  const d = project.dashboard;
  return (
    <>
      <div className="ds-section">
        <h3>대시보드</h3>
        <Field label="제목">
          <input className="ds-input" value={d.title} onChange={(e) => updateDashboard({ title: e.target.value }, 'dash-title')} data-testid="dash-title" />
        </Field>
        <Field label="보고 기간">
          <input className="ds-input" value={d.period} onChange={(e) => updateDashboard({ period: e.target.value }, 'dash-period')} data-testid="dash-period" />
        </Field>
        <Field label="작성 부서 · 머리말">
          <input className="ds-input" value={d.subtitle} onChange={(e) => updateDashboard({ subtitle: e.target.value }, 'dash-subtitle')} />
        </Field>
        <label className="ds-toggle">
          <span>Demo Data 표시</span>
          <input type="checkbox" checked={d.showDemoBadge} onChange={(e) => updateDashboard({ showDemoBadge: e.target.checked })} />
        </label>
      </div>
      <ReportSection />
      <StyleSection />
      <div className="ds-section">
        <h3>출력</h3>
        <div className="ds-kv">
          <span>편집 캔버스</span>
          <span>{(({ output }) => `${output.width} × ${output.height}`)(resolveView(project, 'edit'))}</span>
        </div>
        <div className="ds-kv">
          <span>테마</span>
          <span>Pearl Report</span>
        </div>
        <div className="ds-kv">
          <span>자동 배치</span>
          <span>{LAYOUT_LABEL[project.layoutMode]}</span>
        </div>
        <div className="ds-kv">
          <span>공간 부족</span>
          <span style={{ color: project.layout.overflow.length ? 'var(--danger)' : undefined }}>{project.layout.overflow.length}개</span>
        </div>
      </div>
      <div className="ds-section">
        <h3>위젯 {project.widgets.length}개</h3>
        <div className="ds-wlist">
          {project.widgets.map((w) => (
            <button key={w.id} onClick={() => select(w.id)}>
              <span>{w.title}</span>
              <span>{WIDGET_REGISTRY[w.type].label}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

export function Inspector() {
  const open = useProjectStore((s) => s.inspectorOpen);
  const widget = useProjectStore((s) => s.project.widgets.find((w) => w.id === s.selectedId) ?? null);
  const selectedIds = useProjectStore((s) => s.selectedIds);
  const { toggleInspector } = useProjectStore.getState();
  return (
    <aside className="ds-rail ds-insp" data-open={open} aria-label="속성">
      <div className="ds-rail-head">
        <span className="ds-rail-title">{widget ? '위젯 속성' : '대시보드 설정'}</span>
        <button className="ds-icon" onClick={toggleInspector} aria-label={open ? '속성 패널 접기' : '속성 패널 펼치기'} aria-expanded={open} data-testid="toggle-inspector">
          <IconPanelRight />
        </button>
      </div>
      <div className="ds-rail-body" data-testid="inspector">
        {selectedIds.length > 1 ? <MultiInspector ids={selectedIds} /> : widget ? <WidgetInspector key={widget.id} widget={widget} /> : <DashboardInspector />}
      </div>
    </aside>
  );
}

/** 대시보드 전체 스타일: 프리셋 한 번에 적용 + 배경·곡률·간격·숫자 굵기 개별 조정 */
function StyleSection() {
  const raw = useProjectStore((s) => s.project.dashboard.style);
  const style = currentStyle({ style: raw });
  const { updateDashboard } = useProjectStore.getState();
  const set = (patch: Partial<DashboardStyle>, key?: string) => updateDashboard({ style: { ...style, ...patch } }, key);
  const isHex = /^#[0-9a-f]{6}$/i.test(style.background);
  return (
    <div className="ds-section">
      <h3>전체 디자인</h3>
      <Field label="정보 밀도" hint="글자·여백·그래프 요소 크기">
        <div className="ds-seg full">
          {DENSITIES.map((d) => (
            <button key={d.id} aria-pressed={(style.density ?? 'balanced') === d.id} title={d.hint} onClick={() => set({ density: d.id, gap: d.gap })} data-testid={`density-mode-${d.id}`}>
              {d.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="전체 기본 재질" hint="재질을 따로 고르지 않은 위젯에 적용">
        <select className="ds-input" value={style.material ?? 'auto'} onChange={(e) => useProjectStore.getState().setCanvasMaterial(e.target.value as MaterialId, false)} data-testid="canvas-material">
          {MATERIALS.filter((m) => m.group === 'preset').map((m) => (
            <option key={m.id} value={m.id}>
              {m.id === 'auto' ? '컬렉션 기본' : m.label}
            </option>
          ))}
        </select>
      </Field>
      <button className="ds-btn" style={{ width: '100%', marginBottom: 12 }} onClick={() => useProjectStore.getState().resetAllStyles()} data-testid="reset-all-styles">
        모든 위젯 디자인을 전체 테마에 맞추기
      </button>
      <h3>캔버스 테마</h3>
      <Field label="기본 컬렉션" hint="디자인을 따로 고르지 않은 위젯">
        <div className="ds-collections">
          {COLLECTIONS.map((c) => (
            <button key={c.id} aria-pressed={(style.collection ?? 'pearl') === c.id} onClick={() => set({ collection: c.id })} data-testid={`canvas-collection-${c.id}`} className={`c-${c.id}`}>
              <i />
              {c.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="캔버스 크기" hint="위젯이 들어갈 공간">
        <select className="ds-input" value={style.canvas ?? 'hd'} onChange={(e) => set({ canvas: e.target.value as DashboardStyle['canvas'] })} data-testid="canvas-size">
          {EDIT_CANVASES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="프리셋" hint="한 번에 바꾸기">
        <div className="ds-presets">
          {STYLE_PRESETS.map((p) => {
            const bg = BACKGROUNDS.find((b) => b.id === p.style.background)!;
            const on = (['background', 'radius', 'gap', 'numberStyle'] as const).every((k) => p.style[k] === style[k]);
            return (
              <button key={p.id} aria-pressed={on} onClick={() => set({ ...p.style, collection: style.collection })} data-testid={`preset-${p.id}`}>
                <i style={{ background: `${bg.glow}, ${bg.color}` }}>
                  <b style={{ borderRadius: Math.min(8, p.style.radius / 3) }} />
                  <b style={{ borderRadius: Math.min(8, p.style.radius / 3) }} />
                </i>
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>
      </Field>
      <Field label="배경">
        <div className="ds-swatches wrap">
          {BACKGROUNDS.map((b) => (
            <button key={b.id} aria-label={b.label} title={b.label} aria-pressed={style.background === b.id} style={{ background: `${b.glow}, ${b.color}`, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.12)' }} onClick={() => set({ background: b.id })} data-testid={`bg-${b.id}`} />
          ))}
          <label className="ds-color" title="직접 고르기">
            <input type="color" aria-label="배경색 직접 고르기" value={isHex ? style.background : '#f2f3f7'} onChange={(e) => set({ background: e.target.value }, 'bg-color')} data-testid="bg-custom" />
          </label>
        </div>
      </Field>
      <Field label="모서리 곡률" hint={`${style.radius}px`}>
        <input type="range" min={0} max={44} step={1} value={style.radius} onChange={(e) => set({ radius: Number(e.target.value) }, 'radius')} data-testid="style-radius" />
      </Field>
      <Field label="위젯 간격" hint={`${style.gap}px · 바꾸면 다시 배치`}>
        <input type="range" min={8} max={48} step={2} value={style.gap} onChange={(e) => set({ gap: Number(e.target.value) }, 'gap')} data-testid="style-gap" />
      </Field>
      <Field label="숫자 굵기">
        <div className="ds-seg full">
          {(Object.keys(NUMBER_WEIGHT) as DashboardStyle['numberStyle'][]).map((k) => (
            <button key={k} aria-pressed={style.numberStyle === k} onClick={() => set({ numberStyle: k })} style={{ fontWeight: NUMBER_WEIGHT[k].weight }} data-testid={`num-${k}`}>
              {NUMBER_WEIGHT[k].label}
            </button>
          ))}
        </div>
      </Field>
    </div>
  );
}

/** 보고서 정보 — 모두 선택 사항. 비운 항목은 대시보드에 나타나지 않는다 */
function ReportSection() {
  const r = useProjectStore((s) => s.project.dashboard.report) ?? {};
  const { updateDashboard } = useProjectStore.getState();
  const set = (patch: Partial<NonNullable<typeof r>>, k?: string) => updateDashboard({ report: { ...useProjectStore.getState().project.dashboard.report, ...patch } }, k ? `report:${k}` : undefined);
  const text = (k: 'company' | 'writtenAt' | 'asOf' | 'unitNote' | 'source' | 'note', label: string, ph: string) => (
    <Field key={k} label={label}>
      <input className="ds-input" value={r[k] ?? ''} placeholder={ph} onChange={(e) => set({ [k]: e.target.value }, k)} data-testid={`report-${k}`} />
    </Field>
  );
  return (
    <div className="ds-section">
      <h3>보고서 정보</h3>
      <p className="ds-hint">모두 선택 사항입니다. 비워 두면 표시하지 않습니다.</p>
      {text('company', '회사명', '예: 주식회사 대시')}
      <Field label="회사 로고" hint="이 브라우저 안에서만 처리">
        <ImageField value={r.logo ?? ''} onChange={(src) => set({ logo: src })} testId="report-logo" />
      </Field>
      {text('writtenAt', '작성일', '예: 2026.12.08')}
      {text('asOf', '데이터 기준일', '예: 2026.11.30')}
      {text('unitNote', '통화·표시 단위', '예: 단위 억원, VAT 별도')}
      {text('source', '데이터 출처', '예: ERP 월마감 자료')}
      {text('note', '주석', '예: 잠정치, 12월 확정 예정')}
      <Field label="기밀 표시">
        <select className="ds-input" value={r.confidential ?? ''} onChange={(e) => set({ confidential: e.target.value as never })} data-testid="report-confidential">
          <option value="">표시 안 함</option>
          <option value="사내 한정">사내 한정</option>
          <option value="대외비">대외비</option>
          <option value="기밀">기밀</option>
        </select>
      </Field>
      <label className="ds-check">
        <span>페이지 번호</span>
        <input type="checkbox" checked={!!r.pageNumbers} onChange={(e) => set({ pageNumbers: e.target.checked })} data-testid="report-pages" />
      </label>
      <label className="ds-check">
        <span>DASH STUDIO 표기 숨기기</span>
        <input type="checkbox" checked={!!r.hideBrand} onChange={(e) => set({ hideBrand: e.target.checked })} data-testid="report-hide-brand" />
      </label>
    </div>
  );
}

/** 3D 오브젝트: GLB·GLTF 가져오기(브라우저 안에서만) + 보기 조정(접힘) */
function ModelField({ widget, hint, onChange }: { widget: WidgetInstance<'object3d'>; hint?: string; onChange(patch: Record<string, unknown>, coalesce?: string): void }) {
  const d = widget.data;
  const [err, setErr] = useState('');
  const pick = (file: File | undefined) => {
    setErr('');
    if (!file) return;
    if (!/\.(glb|gltf)$/i.test(file.name)) return setErr('GLB 또는 GLTF 파일만 가져올 수 있습니다.');
    if (file.size > 4 * 1024 * 1024) return setErr('4MB보다 큰 모델은 브라우저 저장 공간을 많이 차지해 가져오지 않습니다.');
    const r = new FileReader();
    r.onload = () => onChange({ glb: String(r.result), glbName: file.name, shape: 'glb', mode: 'decor' });
    r.onerror = () => setErr('파일을 읽지 못했습니다.');
    r.readAsDataURL(file);
  };
  const slider = (k: 'rotY' | 'tilt' | 'zoom', label: string, min: number, max: number, step: number, unit: string) => (
    <label className="ds-range">
      <span>
        {label}
        <b>{k === 'zoom' ? `${Math.round((d[k] ?? 1) * 100)}%` : `${d[k] ?? 0}${unit}`}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={d[k] ?? (k === 'zoom' ? 1 : 0)} onChange={(e) => onChange({ [k]: Number(e.target.value) }, `3d:${k}`)} data-testid={`field-${k}`} />
    </label>
  );
  return (
    <>
      <Field label="GLB · GLTF 파일" hint={hint}>
        <div className="ds-model">
          <label className="ds-btn">
            파일 가져오기
            <input type="file" accept=".glb,.gltf,model/gltf-binary,model/gltf+json" hidden onChange={(e) => pick(e.target.files?.[0])} data-testid="field-glb" />
          </label>
          {d.glbName ? <span title={d.glbName}>{d.glbName}</span> : <span className="muted">없음</span>}
          {d.glb ? (
            <button className="ds-btn ghost" onClick={() => onChange({ glb: undefined, glbName: undefined, shape: 'capsule' })}>
              지우기
            </button>
          ) : null}
        </div>
        {err ? <p className="ds-bind-warn" role="alert">{err}</p> : null}
      </Field>
      <details className="ds-advanced">
        <summary data-testid="object3d-view">보기 조정 · 조명</summary>
        {slider('rotY', '회전', -180, 180, 1, '°')}
        {slider('tilt', '카메라 높이', -30, 60, 1, '°')}
        {slider('zoom', '크기', 0.6, 1.6, 0.02, '')}
        <Field label="조명">
          <select className="ds-input" value={d.light} onChange={(e) => onChange({ light: e.target.value })} data-testid="field-light">
            <option value="studio">스튜디오</option>
            <option value="soft">부드럽게</option>
            <option value="rim">윤곽광</option>
          </select>
        </Field>
      </details>
    </>
  );
}
