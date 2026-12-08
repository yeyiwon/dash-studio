'use client';
// 디자인 편집 도구: 재질 선택(Material Studio), 고급 설정, 맥락 디자인 팝오버, 우클릭 메뉴, 제목 바로 고치기,
// 최근 사용·즐겨찾기. 모든 변경은 디자인만 바꾸며 데이터·위치·크기는 그대로 둔다.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DataSource, MaterialId, MaterialTune, GraphicTune, WidgetInstance } from '@/shared-types';
import { useProjectStore } from '@/project-store/store';
import { WidgetView } from '@/dashboard-renderer/DashboardRenderer';
import { MATERIALS, collectionOf, materialOf } from '@/design-system';
import { OPTIC_DEFAULTS } from '@/design-system/optics';
import { resolveTheme } from '@/theme-engine';
import { boundWidget } from '@/data-engine';
import { getDefinition } from '@/widgets/registry';
import { VariantPicker } from './VariantPicker';
import { DEPTHS, depthOf, supportsDepth } from '@/widgets/dimensional';

const NO_SOURCES: DataSource[] = [];

// ── 최근 사용·즐겨찾기 (이 브라우저에만) ───────────────────
export interface SavedLook {
  type: WidgetInstance['type'];
  variant: string;
  design?: string;
  material?: MaterialId;
  color: string;
}
const RECENT = 'ds:recent-looks';
const FAV = 'ds:fav-looks';
const read = (k: string): SavedLook[] => {
  try {
    const v = JSON.parse(localStorage.getItem(k) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
const write = (k: string, v: SavedLook[]) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const lookOf = (w: WidgetInstance): SavedLook => ({ type: w.type, variant: w.variant, design: w.style.design, material: w.style.material, color: w.style.color });
const same = (a: SavedLook, b: SavedLook) => a.type === b.type && a.variant === b.variant && a.design === b.design && a.material === b.material && a.color === b.color;
export function rememberLook(w: WidgetInstance) {
  const l = lookOf(w);
  write(RECENT, [l, ...read(RECENT).filter((x) => !same(x, l))].slice(0, 12));
}
export function useLooks(type: WidgetInstance['type']) {
  const [v, setV] = useState(0);
  const recent = useMemo(() => (typeof window === 'undefined' ? [] : read(RECENT).filter((l) => l.type === type)), [type, v]);
  const favs = useMemo(() => (typeof window === 'undefined' ? [] : read(FAV).filter((l) => l.type === type)), [type, v]);
  const toggleFav = (w: WidgetInstance) => {
    const l = lookOf(w);
    const all = read(FAV);
    write(FAV, all.some((x) => same(x, l)) ? all.filter((x) => !same(x, l)) : [l, ...all].slice(0, 24));
    setV((n) => n + 1);
  };
  const isFav = (w: WidgetInstance) => read(FAV).some((x) => same(x, lookOf(w)));
  return { recent, favs, toggleFav, isFav, refresh: () => setV((n) => n + 1) };
}

/** 저장된 모양을 위젯에 적용 */
export function applyLook(ids: string[], l: SavedLook) {
  useProjectStore.getState().applyStyle(ids, { variant: l.variant, style: { design: l.design as never, material: l.material, color: l.color as never } });
}

// ── 재질 선택 (실제 위젯으로 미리보기) ──────────────────────
const PW = 420;
const PH = 260;
/** 입체 표현: Dimensional 그래프 디자인에서만 보인다. 같은 모양·같은 데이터, 표현 깊이만 바꾼다 */
export function DepthPicker({ widget, ids }: { widget: WidgetInstance; ids: string[] }) {
  if (!supportsDepth(widget)) return null;
  const cur = depthOf(widget);
  const st = useProjectStore.getState();
  return (
    <div className="ds-depth" role="radiogroup" aria-label="입체 표현" data-testid="depth-picker">
      {DEPTHS.map((d) => (
        <button
          key={d.id}
          role="radio"
          aria-checked={cur === d.id}
          onMouseEnter={() => st.setPreview({ ids, patch: { style: { tune: { ...widget.style.tune, depth: d.id } } } })}
          onMouseLeave={() => st.setPreview(null)}
          onClick={() => {
            st.setPreview(null);
            st.applyStyle(ids, { style: { tune: { ...widget.style.tune, depth: d.id } } });
          }}
          data-testid={`depth-${d.id}`}
        >
          <i className={`d-${d.id}`} aria-hidden="true" />
          {d.label}
        </button>
      ))}
    </div>
  );
}

export function MaterialPicker({ widget, ids, compact = false }: { widget: WidgetInstance; ids: string[]; compact?: boolean }) {
  const dashboard = useProjectStore((s) => s.project.dashboard);
  const sources = useProjectStore((s) => s.project.dataSources ?? NO_SOURCES);
  const theme = useMemo(() => resolveTheme(dashboard), [dashboard]);
  const collection = dashboard.style?.collection ?? 'pearl';
  const w = useMemo(() => boundWidget(widget, sources), [widget, sources]);
  const current = widget.style.material ?? 'auto';
  const st = useProjectStore.getState();
  const list = MATERIALS.filter((m) => m.group === 'preset' || m.id === current);
  return (
    <div className={`ds-materials${compact ? ' compact' : ''}`} role="radiogroup" aria-label="표면 재질" onMouseLeave={() => st.setPreview(null)}>
      {list.map((m) => (
        <button
          key={m.id}
          role="radio"
          aria-checked={current === m.id}
          title={`${m.label} — ${m.note}`}
          onMouseEnter={() => st.setPreview({ ids, patch: { style: { material: m.id } } })}
          onFocus={() => st.setPreview({ ids, patch: { style: { material: m.id } } })}
          onClick={() => {
            st.applyStyle(ids, { style: { material: m.id } });
            rememberLook({ ...widget, style: { ...widget.style, material: m.id } });
          }}
          data-testid={`material-${m.id}`}
        >
          <MaterialPreview widget={w} material={m.id} theme={theme} collection={collection} />
          <span>
            {m.label}
            {m.engine === 'optics' ? <i title="캔버스로 굴절·반사를 계산하는 재질">광학</i> : null}
          </span>
        </button>
      ))}
    </div>
  );
}

const MaterialPreview = memo(function MaterialPreview({ widget, material, theme, collection }: { widget: WidgetInstance; material: MaterialId; theme: ReturnType<typeof resolveTheme>; collection: NonNullable<WidgetInstance['style']['design']> | 'pearl' }) {
  const vw = useMemo(() => ({ ...widget, style: { ...widget.style, material } }) as WidgetInstance, [widget, material]);
  return (
    <div className="pv" aria-hidden>
      <div style={{ width: PW, height: PH, transform: `scale(${110 / PW})`, transformOrigin: '0 0', position: 'relative' }}>
        <WidgetView widget={vw} width={PW} height={PH} theme={theme} collection={collection === 'auto' ? 'pearl' : collection} />
      </div>
    </div>
  );
});

// ── 고급 설정 (기본 접힘. 실제로 렌더러가 쓰는 값만) ────────────
const MAT_FIELDS: { key: keyof MaterialTune; label: string; min: number; max: number; step: number; unit?: string }[] = [
  { key: 'clarity', label: '투명도', min: 0, max: 1, step: 0.05 },
  { key: 'blur', label: '배경 흐림', min: 0, max: 40, step: 1, unit: 'px' },
  { key: 'refraction', label: '굴절 강도', min: 0, max: 1, step: 0.05 },
  { key: 'reflection', label: '반사 강도', min: 0, max: 1, step: 0.05 },
  { key: 'thickness', label: '표면 두께', min: 4, max: 60, step: 1, unit: 'px' },
  { key: 'dispersion', label: '색 분산', min: 0, max: 1, step: 0.05 },
  { key: 'shadow', label: '그림자', min: 0, max: 1, step: 0.05 },
  { key: 'radius', label: '모서리 곡률', min: 0, max: 44, step: 1, unit: 'px' },
];
/** 위젯 종류별로 실제 반영되는 그래프 설정 */
const TUNE_SUPPORT: Partial<Record<WidgetInstance['type'], (keyof GraphicTune)[]>> = {
  line: ['stroke', 'pointSize', 'point', 'refs'],
  area: ['pointSize', 'point', 'refs'],
  bar: ['barGap', 'refs'],
  gauge: ['segments'],
  progress: ['segments'],
};

export function AdvancedSettings({ widget, ids }: { widget: WidgetInstance; ids: string[] }) {
  const canvasMat = useProjectStore((s) => s.project.dashboard.style?.material);
  const collection = collectionOf(widget, useProjectStore.getState().project.dashboard.style?.collection ?? 'pearl');
  const material = materialOf(widget, collection, canvasMat);
  const def = MATERIALS.find((m) => m.id === material);
  const optic = (['frosted', 'liquid', 'pearl-iris', 'smoked', 'metal'] as const).find((k) => k === material);
  const mat = widget.style.mat ?? {};
  const tune = widget.style.tune ?? {};
  const st = useProjectStore.getState();
  const setMat = (patch: Partial<MaterialTune>) => st.applyStyle(ids, { style: { mat: { ...mat, ...patch } } });
  const setTune = (patch: Partial<GraphicTune>) => st.applyStyle(ids, { style: { tune: { ...tune, ...patch } } });
  // 분절 수는 분절형 디자인에서만 실제로 쓰인다
  const segVariants: Record<string, string[]> = { gauge: ['arc', 'blocks'], progress: ['steps', 'segradial'] };
  const lineGeneric = widget.type !== 'line' || !['dual', 'layered'].includes(widget.variant);
  const support0 = (TUNE_SUPPORT[widget.type] ?? []).filter((k) => k !== 'segments' || (segVariants[widget.type] ?? []).includes(widget.variant));
  const barVertical = widget.type !== 'bar' || ['vertical', 'pill', 'segmented', 'dotbar', 'lollipop', 'minimal'].includes(widget.variant);
  const support = support0.filter((k) => (lineGeneric || !['stroke', 'point', 'pointSize'].includes(k)) && (barVertical || !['barGap', 'refs'].includes(k)) && (widget.type !== 'area' || widget.variant !== 'spark' || k !== 'refs') && (widget.type !== 'area' || ['smooth', 'linear'].includes(widget.variant) || !['point', 'pointSize'].includes(k)));
  const value = (k: keyof MaterialTune): number => (mat[k] as number | undefined) ?? (optic && k in OPTIC_DEFAULTS[optic] ? (OPTIC_DEFAULTS[optic] as unknown as Record<string, number>)[k] : k === 'shadow' ? 0.3 : k === 'radius' ? 16 : 0);
  return (
    <details className="ds-advanced" data-testid="advanced">
      <summary>고급 설정</summary>
      <p className="hint">비워 두면 전문가 프리셋 값을 씁니다. 지금 재질({def?.label ?? material})과 위젯 종류에서 실제로 반영되는 항목만 보입니다.</p>
      {(def?.tunes ?? []).map((k) => {
        const f = MAT_FIELDS.find((x) => x.key === k)!;
        const v = value(k);
        return (
          <label key={k} className="ds-range">
            <span>
              {f.label}
              <b>{f.max <= 1 ? Math.round(v * 100) + '%' : `${Math.round(v)}${f.unit ?? ''}`}</b>
            </span>
            <input type="range" min={f.min} max={f.max} step={f.step} value={v} onChange={(e) => setMat({ [k]: Number(e.target.value) })} data-testid={`mat-${k}`} />
          </label>
        );
      })}
      {support.includes('stroke') ? <Range label="선 굵기" min={1} max={6} step={0.5} v={tune.stroke ?? 2.5} unit="px" on={(v) => setTune({ stroke: v })} id="tune-stroke" /> : null}
      {support.includes('pointSize') ? <Range label="데이터 포인트 크기" min={2} max={10} step={0.5} v={tune.pointSize ?? 4.5} unit="px" on={(v) => setTune({ pointSize: v })} id="tune-point-size" /> : null}
      {support.includes('barGap') ? <Range label="막대 간격" min={0.05} max={0.7} step={0.05} v={tune.barGap ?? 0.35} pct on={(v) => setTune({ barGap: v })} id="tune-bar-gap" /> : null}
      {support.includes('segments') ? <Range label="분절 수" min={6} max={48} step={1} v={tune.segments ?? 24} on={(v) => setTune({ segments: v })} id="tune-segments" /> : null}
      <Range label="글자·숫자 크기" min={0.85} max={1.25} step={0.05} v={tune.fontScale ?? 1} pct on={(v) => setTune({ fontScale: v })} id="tune-font" />
      {support.includes('point') ? (
        <label className="ds-range">
          <span>데이터 포인트</span>
          <select className="ds-input" value={tune.point ?? 'auto'} onChange={(e) => setTune({ point: e.target.value as GraphicTune['point'] })} data-testid="tune-point">
            <option value="auto">디자인 기본</option>
            <option value="none">없음</option>
            <option value="dot">점</option>
            <option value="ring">링</option>
            <option value="highlight">마지막 값 강조</option>
            <option value="label">모든 값 표시</option>
          </select>
        </label>
      ) : null}
      {support.includes('refs') ? (
        <div className="ds-refs">
          <span>비교선</span>
          <label>
            <input type="checkbox" checked={!!tune.refs?.average} onChange={(e) => setTune({ refs: { ...tune.refs, average: e.target.checked } })} data-testid="tune-ref-average" /> 평균
          </label>
          <label>
            <input type="checkbox" checked={!!tune.refs?.previous} onChange={(e) => setTune({ refs: { ...tune.refs, previous: e.target.checked } })} data-testid="tune-ref-previous" /> 이전 기간
          </label>
          <label className="target">
            목표
            <input
              type="number"
              className="ds-input"
              placeholder="값"
              value={tune.refs?.target ?? ''}
              onChange={(e) => setTune({ refs: { ...tune.refs, target: e.target.value === '' ? null : Number(e.target.value) } })}
              data-testid="tune-ref-target"
            />
          </label>
        </div>
      ) : null}
      <button className="ds-btn" style={{ width: '100%', marginTop: 6 }} onClick={() => st.applyStyle(ids, { style: { mat: undefined, tune: undefined } })} data-testid="advanced-reset">
        고급 설정을 프리셋 값으로
      </button>
    </details>
  );
}

function Range({ label, min, max, step, v, on, unit, pct, id }: { label: string; min: number; max: number; step: number; v: number; on: (v: number) => void; unit?: string; pct?: boolean; id: string }) {
  return (
    <label className="ds-range">
      <span>
        {label}
        <b>{pct ? `${Math.round(v * 100)}%` : `${v}${unit ?? ''}`}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => on(Number(e.target.value))} data-testid={id} />
    </label>
  );
}

// ── 맥락 디자인 팝오버: 위젯을 고르면 바로 옆에서 그래프 디자인·재질을 실제 미리보기로 ──
export function DesignPopover({ widgetId, onClose, anchor }: { widgetId: string; onClose: () => void; anchor: HTMLElement | null }) {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!anchor) return;
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const W = 336;
      const vh = window.innerHeight;
      // 캔버스 영역 안에서: 도구막대 오른쪽 → 왼쪽 → 캔버스 오른쪽 끝 순서로 (속성·갤러리 패널을 가리지 않게)
      const stage = document.querySelector('.ds-stage')?.getBoundingClientRect() ?? { left: 0, right: window.innerWidth };
      const left = r.right + 10 + W <= stage.right - 8 ? r.right + 10 : r.left - 10 - W >= stage.left + 8 ? r.left - 10 - W : Math.max(stage.left + 8, stage.right - 8 - W);
      const top = Math.max(64, Math.min(r.top, vh - Math.min(560, vh * 0.72) - 12));
      setPos({ left, top });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor]);
  const widget = useProjectStore((s) => s.project.widgets.find((w) => w.id === widgetId));
  const sel = useProjectStore((s) => s.selectedIds);
  const ids = useMemo(() => (sel.length > 1 ? sel : [widgetId]), [sel, widgetId]);
  const [tab, setTab] = useState<'graph' | 'material'>('graph');
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => (window.removeEventListener('keydown', k), useProjectStore.getState().setPreview(null));
  }, [onClose]);
  if (!widget || typeof document === 'undefined') return null;
  return createPortal(
    <div className="ds-design-pop" role="dialog" aria-label="디자인" data-testid="design-popover" onPointerDown={(e) => e.stopPropagation()} style={pos ?? { visibility: 'hidden' }}>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'graph'} onClick={() => setTab('graph')} data-testid="dp-tab-graph">
          그래프 디자인 <small>{getDefinition(widget.type).variants.length}</small>
        </button>
        <button role="tab" aria-selected={tab === 'material'} onClick={() => setTab('material')} data-testid="dp-tab-material">
          재질
        </button>
        {ids.length > 1 ? <span className="many">{ids.length}개 위젯에 적용</span> : null}
      </div>
      <div className="body">{tab === 'graph' ? (
          <>
            <DepthPicker widget={widget} ids={ids} />
            <VariantPicker widget={widget} ids={ids} />
          </>
        ) : <MaterialPicker widget={widget} ids={ids} compact />}</div>
      <p className="foot">가리키면 캔버스에서 미리 보고, 누르면 적용됩니다. 데이터·위치·크기는 그대로입니다.</p>
    </div>,
    document.body,
  );
}

// ── 우클릭 메뉴 ──────────────────────────────────────────
const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';
export function ContextMenu({ at, onClose, onRename }: { at: { id: string; x: number; y: number }; onClose: () => void; onRename: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const st = useProjectStore.getState();
  const sel = useProjectStore((s) => s.selectedIds);
  const ids = useMemo(() => (sel.includes(at.id) && sel.length > 1 ? sel : [at.id]), [sel, at.id]);
  const clip = useProjectStore((s) => s.styleClipboard);
  const w = useProjectStore((s) => s.project.widgets.find((x) => x.id === at.id));
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const close = (e: Event) => !ref.current?.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', key);
    return () => (window.removeEventListener('pointerdown', close, true), window.removeEventListener('keydown', key));
  }, [onClose]);
  if (!w) return null;
  const run = (f: () => void) => () => (f(), onClose());
  const many = ids.length > 1;
  const left = Math.min(at.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 250);
  const top = Math.min(at.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 360);
  return (
    <div ref={ref} className="ds-menu" role="menu" style={{ left, top }} data-testid="context-menu">
      <div className="head">{many ? `위젯 ${ids.length}개` : w.title}</div>
      {!many ? (
        <>
          <button role="menuitem" onClick={run(() => onRename(at.id))} data-testid="cm-rename">
            제목 바꾸기<kbd>더블클릭</kbd>
          </button>
          <button
            role="menuitem"
            onClick={run(() => {
              if (!useProjectStore.getState().inspectorOpen) st.toggleInspector();
              setTimeout(() => window.dispatchEvent(new Event('ds:focus-data')), 60);
            })}
            data-testid="cm-data"
          >
            데이터 수정
          </button>
          <button role="menuitem" onClick={run(() => window.dispatchEvent(new CustomEvent('ds:open-design-pop', { detail: at.id })))} data-testid="cm-design">
            그래프 디자인·재질
          </button>
          <span className="sep" />
          <button role="menuitem" onClick={run(() => st.duplicateWidget(at.id))} data-testid="cm-duplicate">
            복제<kbd>{MOD}D</kbd>
          </button>
          <button
            role="menuitem"
            onClick={run(() => {
              st.setPlaceIntent({ kind: 'near', target: at.id });
              window.dispatchEvent(new Event('ds:open-add'));
            })}
            data-testid="cm-add-near"
          >
            옆에 위젯 추가
          </button>
          <button role="menuitem" onClick={run(() => st.copyStyle(at.id))} data-testid="cm-copy-style">
            스타일 복사<kbd>{MOD === '⌘' ? '⌥⌘C' : 'Ctrl+Alt+C'}</kbd>
          </button>
        </>
      ) : null}
      <button role="menuitem" disabled={!clip} onClick={run(() => st.pasteStyle(ids))} data-testid="cm-paste-style">
        스타일 붙여넣기<kbd>{MOD === '⌘' ? '⌥⌘V' : 'Ctrl+Alt+V'}</kbd>
      </button>
      <button role="menuitem" onClick={run(() => st.resetStyle(ids))} data-testid="cm-reset-style">
        디자인 초기화
      </button>
      {!many ? (
        <button role="menuitem" onClick={run(() => st.togglePin(at.id))} data-testid="cm-pin">
          {w.placement?.pin ? '위치 고정 해제' : '위치 고정'}
        </button>
      ) : null}
      <span className="sep" />
      <button role="menuitem" className="danger" onClick={run(() => st.removeWidgets(ids))} data-testid="cm-delete">
        삭제<kbd>Delete</kbd>
      </button>
    </div>
  );
}

// ── 제목 바로 고치기 ─────────────────────────────────────
export function TitleEditor({ rect, inv, value, onDone }: { rect: { left: number; top: number; width: number }; inv: number; value: string; onDone: (v: string | null) => void }) {
  const [v, setV] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <input
      ref={ref}
      className="ds-title-edit"
      data-editor-only=""
      data-testid="title-editor"
      aria-label="위젯 제목"
      value={v}
      style={{ left: rect.left + 18, top: rect.top + 16, width: Math.max(220, rect.width - 36), fontSize: 15 * Math.max(1, inv * 0.9) }}
      onChange={(e) => setV(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onDone(v.trim() || value);
        if (e.key === 'Escape') onDone(null);
        e.stopPropagation();
      }}
      onBlur={() => onDone(v.trim() || value)}
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
}
