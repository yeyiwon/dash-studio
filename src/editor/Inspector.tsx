'use client';
import { useProjectStore } from '@/project-store/store';
import type { ColorKey, CurrencyUnit, Importance, SeriesPoint, ValueKind, WidgetInstance } from '@/shared-types';
import { getDefinition, WIDGET_REGISTRY } from '@/widgets/registry';
import { CURRENCY_UNIT_OPTIONS, unitDivisor, unitLabel } from '@/widgets/format';
import { BACKGROUNDS, DEFAULT_STYLE, NUMBER_WEIGHT, STYLE_PRESETS, pearlReport } from '@/theme-engine';
import type { DashboardStyle } from '@/shared-types';
import { ChecklistEditor, Field, ImageField, MatrixEditor, NumberInput, SeriesEditor, TextTableEditor } from './fields';
import { IconPanelRight, IconTrash } from './icons';
import { LAYOUT_LABEL } from './Toolbar';
import { SIZE_CLASS, SIZE_CLASS_ORDER } from '@/widgets/meta';
import { resolveView } from '@/canvas';

const COLORS: { key: ColorKey; label: string }[] = [
  { key: 'ice', label: '아이스 블루' },
  { key: 'amethyst', label: '아메시스트' },
  { key: 'teal', label: '틸' },
  { key: 'graphite', label: '그래파이트' },
  { key: 'coral', label: '코랄' },
];

function WidgetInspector({ widget }: { widget: WidgetInstance }) {
  const def = getDefinition(widget.type);
  const { updateWidget, updateWidgetData, removeWidget, setPlacement, togglePin } = useProjectStore.getState();
  const data = widget.data as unknown as Record<string, unknown>;
  const kind = (data.kind as ValueKind | undefined) ?? 'count';
  const div = unitDivisor(kind, widget.style.currencyUnit);
  const unitHint = kind === 'currency' ? `${unitLabel(kind, widget.style.currencyUnit)} 단위로 입력` : undefined;
  const key = (k: string) => `${widget.id}:${k}`;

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
      </div>

      <div className="ds-section">
        <h3>디자인</h3>
        <Field label="Variant" hint="데이터는 유지됩니다">
          <div className="ds-seg full">
            {def.variants.map((v) => (
              <button key={v.id} aria-pressed={widget.variant === v.id} onClick={() => updateWidget(widget.id, { variant: v.id })} data-testid={`variant-${v.id}`}>
                {v.label}
              </button>
            ))}
          </div>
        </Field>
        {widget.type !== 'donut' ? (
          <Field label="색상">
            <div className="ds-swatches">
              {COLORS.map((c) => (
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
        ) : null}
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

      <div className="ds-section">
        <h3>데이터</h3>
        {def.fields.map((f) => {
          const v = data[f.key];
          if (f.kind === 'select')
            return (
              <Field key={f.key} label={f.label}>
                <select className="ds-input" value={String(v)} onChange={(e) => updateWidgetData(widget.id, { [f.key]: e.target.value })} data-testid={`field-${f.key}`}>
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
        <Field label="머리말">
          <input className="ds-input" value={d.subtitle} onChange={(e) => updateDashboard({ subtitle: e.target.value }, 'dash-subtitle')} />
        </Field>
        <label className="ds-toggle">
          <span>Demo Data 표시</span>
          <input type="checkbox" checked={d.showDemoBadge} onChange={(e) => updateDashboard({ showDemoBadge: e.target.checked })} />
        </label>
      </div>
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
        {widget ? <WidgetInspector key={widget.id} widget={widget} /> : <DashboardInspector />}
      </div>
    </aside>
  );
}

/** 대시보드 전체 스타일: 프리셋 한 번에 적용 + 배경·곡률·간격·숫자 굵기 개별 조정 */
function StyleSection() {
  const raw = useProjectStore((s) => s.project.dashboard.style);
  const style = { ...DEFAULT_STYLE, ...raw };
  const { updateDashboard } = useProjectStore.getState();
  const set = (patch: Partial<DashboardStyle>, key?: string) => updateDashboard({ style: { ...style, ...patch } }, key);
  const isHex = /^#[0-9a-f]{6}$/i.test(style.background);
  return (
    <div className="ds-section">
      <h3>대시보드 스타일</h3>
      <Field label="프리셋" hint="한 번에 바꾸기">
        <div className="ds-presets">
          {STYLE_PRESETS.map((p) => {
            const bg = BACKGROUNDS.find((b) => b.id === p.style.background)!;
            const on = JSON.stringify(p.style) === JSON.stringify(style);
            return (
              <button key={p.id} aria-pressed={on} onClick={() => set(p.style)} data-testid={`preset-${p.id}`}>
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
