// Project Store — 프로젝트 상태 + 실행 취소/다시 실행.
// 선택·패널·확대율 같은 편집기 UI 상태는 히스토리에 넣지 않는다.
import { create } from 'zustand';
import type { CurrencyUnit, DataBinding, DataSource, CaptureSettings, Importance, LayoutMode, Project, SizeClass, WidgetInstance, WidgetPlacement, WidgetStyle, WidgetType } from '@/shared-types';
import { placeNew, removeLocal, swapLocal, fitsRect, type EditContext } from '@/layout-engine';
import { editArea, editLayout } from '@/canvas';
import { currentStyle } from '@/theme-engine';
import { getDefinition } from '@/widgets/registry';
import { demoProject } from './demo';
import { BINDABLE, MULTI_Y, boundWidget } from '@/data-engine';
import { unitReadable } from '@/data-engine/recommend';
import { presetLayout, type PresetId } from '@/layout-engine/presets';
import { moveWithIntent, placeWithIntent, recommendLayouts, smartLayout, type Intent, type RecommendationId } from '@/layout-engine/intelligent';
import type { CollectionId, DashboardStyle } from '@/shared-types';

const HISTORY_LIMIT = 100;

/** 디자인만 바꾸는 패치 (데이터·배치와 무관) */
export interface StylePatch {
  variant?: string;
  style?: Partial<WidgetStyle>;
}
const COALESCE_MS = 700;

interface UiState {
  selectedId: string | null;
  libraryOpen: boolean;
  inspectorOpen: boolean;
  zoom: number | 'fit';
  captureMode: boolean;
  /** 캔버스 도구: 선택(위젯 선택·이동) / 손(화면 이동) */
  tool: 'select' | 'hand';
  /** 공간 부족 등 사용자에게 알릴 안내 (at으로 같은 문구도 다시 띄운다) */
  notice: { text: string; at: number } | null;
  notify(text: string): void;
  /** 이 위젯을 지금 추가할 수 있는가 (배치를 바꾸지 않고 판단만) */
  canAdd(type: WidgetType): boolean;
  /** 다른 기능의 위젯으로 교체: 같은 칸에 최소 크기가 맞으면 그대로, 아니면 재배치, 그래도 안 되면 거부 */
  replaceType(id: string, type: WidgetType): boolean;
}

interface StoreState extends UiState {
  project: Project;
  past: Project[];
  future: Project[];
  lastCommit: { key: string; at: number } | null;

  addWidget(type: WidgetType, opts?: { variant?: string; size?: SizeClass; style?: Partial<WidgetStyle>; at?: number; intent?: Intent }): string;
  /** 위젯을 추가할 때의 배치 의도(자동·위·아래·…·특정 위젯 옆). 편집 세션 상태이며 저장하지 않는다 */
  placeIntent: Intent;
  setPlaceIntent(i: Intent): void;
  /** 추가 전 미리보기: 이 종류를 지금 의도대로 넣으면 어디에 놓이는가 (null이면 공간 부족) */
  placeGhost: { type: WidgetType; layout: Project['layout']; newId: string } | null | false;
  /** intent를 주면 지금 고른 의도 대신 그 의도로 미리 본다(캔버스 위치 영역에 마우스를 올렸을 때) */
  previewAdd(type: WidgetType | null, intent?: Intent): void;
  /** 위젯 추가 메뉴가 열려 있는가 — 열려 있으면 캔버스에 넣을 위치 영역을 보여 준다 */
  addOpen: boolean;
  setAddOpen(open: boolean): void;
  /** 위치 영역의 가능/불가능을 판단할 기준 위젯 종류(추가 메뉴에서 마지막으로 가리킨 종류) */
  addProbe: WidgetType;
  /** 이 종류를 이 의도로 넣을 수 있는가 */
  intentFeasible(type: WidgetType, intent: Intent): boolean;
  /** 배치 추천 적용 */
  applyRecommendation(id: RecommendationId): boolean;
  /** 갤러리의 디자인 교체: 디자인·크기만 바꾸고 데이터는 유지. 한 번의 실행 취소 단위 */
  applyDesign(id: string, patch: { variant?: string; style?: Partial<WidgetStyle>; size?: SizeClass }): void;
  removeWidget(id: string): void;
  /** 순서를 바꾼다(드래그). 순서가 곧 배치 우선순위다 */
  moveWidget(id: string, toIndex: number): void;
  /** 드래그로 앞·뒤·가장자리에 옮기기 (한 번의 실행 취소 단위) */
  moveWidgetTo(id: string, intent: Intent): boolean;
  swapWidgets(a: string, b: string): boolean | void;
  setPlacement(id: string, patch: Partial<WidgetPlacement>): void;
  /** 현재 자리에 고정/해제 */
  togglePin(id: string): void;
  /** 순서·수동 크기·고정을 모두 초기화하고 자동 배치 */
  autoArrange(): void;
  setCapture(patch: Partial<CaptureSettings>): void;
  /** 템플릿으로 바꾼다. 실행 취소로 되돌릴 수 있다 */
  loadProject(next: Project): void;
  updateWidget(id: string, patch: Partial<Pick<WidgetInstance, 'title' | 'variant' | 'importance' | 'style'>>, coalesceKey?: string): void;
  updateWidgetData(id: string, data: Record<string, unknown>, coalesceKey?: string): void;
  setLayoutMode(mode: LayoutMode): void;
  relayout(): void;
  setProjectName(name: string): void;
  updateDashboard(patch: Partial<Project['dashboard']>, coalesceKey?: string): void;
  undo(): void;
  redo(): void;
  /** 작업 기록에서 n단계 뒤로(음수) 또는 앞으로(양수) */
  travel(steps: number): void;
  duplicateWidget(id: string): void;
  setTool(tool: 'select' | 'hand'): void;
  /** 데이터 소스 추가·수정 (id가 같으면 교체). 연결된 위젯은 다음 렌더에서 함께 바뀐다. 배치는 건드리지 않는다 */
  upsertSource(source: DataSource, coalesceKey?: string): void;
  /** 소스 삭제. 연결된 위젯은 마지막 값을 고정해 그대로 남긴다 */
  removeSource(id: string): void;
  /** 위젯 연결 설정/해제. 해제하면 마지막 연결 값을 위젯 데이터로 보존한다 */
  setBinding(widgetId: string, binding: DataBinding | null, coalesceKey?: string): void;
  /** 데이터 표에서 제안받은 위젯들을 한 번에 추가한다. 모두 넣을 공간이 없으면 하나도 넣지 않고 넣을 수 있는 개수를 돌려준다 */
  addFromData(items: { type: WidgetType; title: string; binding: DataBinding; currencyUnit?: CurrencyUnit }[]): { ok: boolean; fits: number };
  /** 레이아웃 틀 적용. 위젯을 추가하지 않고, 고정·크기 고정이 있으면 적용하지 않는다. 적용 여부를 돌려준다 */
  applyLayoutPreset(id: PresetId): boolean;
  /** 테마 적용. overwrite면 개별 디자인을 지운다(디자인 고정 위젯 제외) */
  applyTheme(style: Partial<DashboardStyle> & { collection: CollectionId }, overwrite: boolean): boolean;
  /** 다른 프로젝트로 전환 (기록 초기화) */
  openProject(project: Project): void;
  /** 데이터 스튜디오 열기 (소스 id 지정 가능) */
  dataStudio: { open: boolean; sourceId: string | null };
  openDataStudio(sourceId?: string | null): void;
  closeDataStudio(): void;
  canUndo(): boolean;
  canRedo(): boolean;
  reset(project?: Project): void;

  select(id: string | null): void;
  /** 다중 선택 (Shift·⌘ 클릭). 기본 선택(selectedId)도 함께 들어 있다 */
  selectedIds: string[];
  toggleSelect(id: string): void;
  /** 적용 전 미리보기: 캔버스에만 잠시 반영하고 기록하지 않는다 */
  preview: { ids: string[]; patch: StylePatch } | null;
  setPreview(p: { ids: string[]; patch: StylePatch } | null): void;
  /** 여러 위젯에 같은 디자인을 한 번에 (한 번의 실행 취소) */
  applyStyle(ids: string[], patch: StylePatch): void;
  /** 스타일 복사·붙여넣기 (그래프 디자인은 같은 종류일 때만) */
  styleClipboard: { type: WidgetType; variant: string; style: WidgetStyle } | null;
  copyStyle(id: string): void;
  pasteStyle(ids: string[]): void;
  /** 위젯 디자인을 기본값으로 (데이터·위치·크기는 그대로) */
  resetStyle(ids: string[]): void;
  /** 모든 위젯의 개별 디자인을 지우고 전체 테마를 따르게 (디자인 고정 위젯 제외) */
  resetAllStyles(): void;
  /** 숫자 표시 형식 일괄 적용 — 통화 단위는 모든 위젯, 소수점은 데이터에 연결된 위젯. 한 번의 실행 취소 단위 */
  applyNumberFormat(f: { currencyUnit?: CurrencyUnit; decimals?: number | null }): void;
  /** 여러 위젯 삭제 (한 번의 실행 취소) */
  removeWidgets(ids: string[]): void;
  /** 대시보드 전체 기본 재질. clearOverrides면 위젯별 재질을 지운다(디자인 고정 제외) */
  setCanvasMaterial(material: DashboardStyle['material'], clearOverrides: boolean): void;
  toggleLibrary(): void;
  toggleInspector(): void;
  setZoom(z: number | 'fit'): void;
  setCaptureMode(on: boolean): void;
  workspaceMode: boolean;
  setWorkspaceMode(on: boolean): void;
}

function nextWidgetId(widgets: WidgetInstance[]): string {
  let max = 0;
  for (const w of widgets) {
    const n = Number(w.id.replace(/^w-/, ''));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `w-${max + 1}`;
}

/** 고정되지 않은 위젯을 전체 재배치 (자동 배치 버튼·배치 방식 변경·템플릿) */
function withLayout(p: Project): Project {
  return { ...p, layout: editLayout(p) };
}

/** 지금 크기를 최대한 유지하며 재배치. 캔버스 안에 들어가지 않으면 null */
function withLayoutKeep(p: Project): Project | null {
  const layout = editLayout(p, { prev: p.layout, keepSizes: true });
  return layout.overflow.length ? null : { ...p, layout };
}

const ctxOf = (p: Project): EditContext => ({ widgets: p.widgets, layout: p.layout, mode: p.layoutMode, area: editArea(p) });

/** 배치 결과가 지금보다 위젯을 더 많이 빼게 되면 적용하지 않는다(위젯을 임의로 숨기지 않는다) */
const dropsWidgets = (cur: Project, next: Project) => next.layout.overflow.length > cur.layout.overflow.length;
export const KEEP_ALL_MESSAGE = '이 배치로는 지금 위젯을 모두 넣을 수 없어 적용하지 않았습니다. 위젯을 줄이거나 캔버스를 키워 주세요.';

export const FULL_MESSAGE = '대시보드 공간이 가득 찼습니다. 기존 위젯을 제거하거나 캔버스 크기를 변경해 주세요.';

const placementOf = (w: WidgetInstance): WidgetPlacement => w.placement ?? { size: 'auto' };

function newWidget(project: Project, type: WidgetType, opts: { variant?: string; size?: SizeClass; style?: Partial<WidgetStyle> }): WidgetInstance {
  const def = getDefinition(type);
  const seed = def.create();
  return {
    id: nextWidgetId(project.widgets),
    type,
    importance: 2 as Importance,
    ...seed,
    variant: opts.variant && def.variants.some((v) => v.id === opts.variant) ? opts.variant : seed.variant,
    style: { ...seed.style, ...opts.style },
    placement: { size: opts.size ?? 'auto' },
  } as WidgetInstance;
}

/** 대상 위젯이 지워졌으면 자동으로 */
const validIntent = (i: Intent, p: Project): Intent => ('target' in i && !p.widgets.some((w) => w.id === i.target) ? { kind: 'auto' } : i);

export const useProjectStore = create<StoreState>((set, get) => {
  /** 새 프로젝트 상태를 히스토리와 함께 반영. 같은 coalesceKey로 연속 입력하면 하나로 합친다. */
  const commit = (next: Project, coalesceKey?: string) => {
    const { project, past, lastCommit } = get();
    const now = Date.now();
    const merge = coalesceKey && lastCommit && lastCommit.key === coalesceKey && now - lastCommit.at < COALESCE_MS;
    set({
      project: next,
      past: merge ? past : [...past, project].slice(-HISTORY_LIMIT),
      future: [],
      lastCommit: coalesceKey ? { key: coalesceKey, at: now } : null,
    });
  };

  return {
    project: demoProject(),
    past: [],
    future: [],
    lastCommit: null,
    selectedId: null,
    libraryOpen: true,
    inspectorOpen: true,
    zoom: 'fit',
    captureMode: false,
    workspaceMode: false,
    tool: 'select',
    notice: null,
    notify(text) {
      set({ notice: { text, at: Date.now() } });
    },

    addWidget(type, opts = {}) {
      const { project } = get();
      const widget = newWidget(project, type, opts);
      const id = widget.id;
      // 위젯 위에 놓았을 때(드롭 대상)는 그 위젯의 칸을 먼저 나눈다
      if (opts.at !== undefined) {
        const widgets = [...project.widgets];
        const at = Math.max(0, Math.min(widgets.length, opts.at));
        const placed = placeNew(ctxOf(project), widget, project.widgets[at]?.id);
        if (!placed) {
          get().notify(FULL_MESSAGE);
          return '';
        }
        widgets.splice(at, 0, widget);
        commit({ ...project, widgets, layout: placed.layout });
      } else {
        const placed = placeWithIntent(ctxOf(project), widget, validIntent(opts.intent ?? get().placeIntent, project));
        if (!placed) {
          get().notify(FULL_MESSAGE);
          return '';
        }
        commit({ ...project, widgets: placed.widgets, layout: placed.layout });
      }
      set({ selectedId: id, selectedIds: [id], placeGhost: null });
      return id;
    },

    placeIntent: { kind: 'auto' },
    setPlaceIntent(i) {
      set({ placeIntent: i });
    },
    placeGhost: null,
    previewAdd(type, intent) {
      if (!type) return set({ placeGhost: null });
      const { project, placeIntent } = get();
      const widget = newWidget(project, type, {});
      const placed = placeWithIntent(ctxOf(project), widget, validIntent(intent ?? placeIntent, project));
      set({ placeGhost: placed ? { type, layout: placed.layout, newId: widget.id } : false, addProbe: type });
    },
    addOpen: false,
    setAddOpen(open) {
      set(open ? { addOpen: true } : { addOpen: false, placeGhost: null });
    },
    addProbe: 'kpi',
    intentFeasible(type, intent) {
      const { project } = get();
      const seed = getDefinition(type).create();
      const probe = { id: '__probe__', type, importance: 2, ...seed, placement: { size: 'auto' } } as WidgetInstance;
      return placeWithIntent(ctxOf(project), probe, validIntent(intent, project)) !== null;
    },

    applyRecommendation(id) {
      const { project } = get();
      if (project.widgets.some((w) => w.placement?.pin)) {
        get().notify('고정한 위젯이 있어 추천 배치를 적용하지 않았습니다. 고정을 풀면 적용할 수 있습니다.');
        return false;
      }
      const r = recommendLayouts(project.widgets, project.layoutMode, editArea(project)).find((x) => x.id === id);
      if (!r) {
        get().notify('지금 위젯으로는 이 배치를 만들 수 없습니다.');
        return false;
      }
      // 위젯 순서는 그대로 두고 배치만 바꾼다 (같은 추천을 다시 계산해도 같은 결과)
      const widgets = project.widgets.map((w) => ({ ...w, placement: { ...placementOf(w), span: null } }));
      commit({ ...project, widgets, layout: r.layout, layoutPreset: null });
      return true;
    },

    canAdd(type) {
      const { project } = get();
      const seed = getDefinition(type).create();
      const probe = { id: '__probe__', type, importance: 2, ...seed, placement: { size: 'auto' } } as WidgetInstance;
      // 넣을 수 있는지만 본다: 국소 삽입 또는 크기를 유지한 재배치가 되는가 (placeWithIntent의 자동 후보와 같은 판정, 훨씬 가볍다)
      return placeNew(ctxOf(project), probe) !== null;
    },

    replaceType(id, type) {
      const { project } = get();
      const old = project.widgets.find((w) => w.id === id);
      if (!old) return false;
      const seed = getDefinition(type).create();
      // 데이터 연결은 새 종류도 연결할 수 있으면 그대로 옮긴다(값 열 수만 맞춘다) — 그래프 종류만 바뀐다
      const keepBinding = old.binding && BINDABLE.includes(type) ? { ...old.binding, y: MULTI_Y.includes(type) ? old.binding.y : type === 'variance' ? old.binding.y.slice(0, 2) : old.binding.y.slice(0, 1) } : undefined;
      const next = { id, type, importance: old.importance, ...seed, title: old.title || seed.title, style: { ...seed.style, design: old.style.design, color: old.style.color, material: old.style.material }, placement: { ...placementOf(old), span: null }, ...(keepBinding ? { binding: keepBinding } : {}) } as WidgetInstance;
      const widgets = project.widgets.map((w) => (w.id === id ? next : w));
      const item = project.layout.items.find((i) => i.widgetId === id)!;
      if (fitsRect(ctxOf(project), next, item)) {
        commit({ ...project, widgets });
        return true;
      }
      const re = withLayoutKeep({ ...project, widgets });
      if (!re) {
        get().notify('이 자리에서는 선택한 위젯의 최소 크기를 지킬 수 없습니다. 다른 위젯을 줄이거나 제거해 주세요.');
        return false;
      }
      commit(re);
      return true;
    },

    applyDesign(id, patch) {
      const { project } = get();
      const widgets = project.widgets.map((w) =>
        w.id === id
          ? ({
              ...w,
              variant: patch.variant ?? w.variant,
              style: { ...w.style, ...patch.style },
              placement: patch.size ? { ...placementOf(w), size: patch.size, span: null } : w.placement,
            } as WidgetInstance)
          : w,
      );
      const next = { ...project, widgets };
      if (!patch.size) return commit(next);
      const re = withLayoutKeep(next);
      if (!re) return get().notify('공간이 부족해 이 크기로 바꿀 수 없습니다.');
      commit(re);
    },

    moveWidget(id, toIndex) {
      const { project } = get();
      const from = project.widgets.findIndex((w) => w.id === id);
      if (from < 0) return;
      const to = Math.max(0, Math.min(project.widgets.length - 1, toIndex));
      if (from === to) return;
      const widgets = [...project.widgets];
      const [w] = widgets.splice(from, 1);
      widgets.splice(to, 0, w);
      const re = withLayoutKeep({ ...project, widgets });
      if (re) commit(re);
    },

    moveWidgetTo(id, intent) {
      const { project } = get();
      const r = moveWithIntent(ctxOf(project), id, validIntent(intent, project));
      if (!r) {
        get().notify('그 자리에는 이 위젯이 들어갈 공간이 없어 옮기지 않았습니다.');
        return false;
      }
      commit({ ...project, widgets: r.widgets, layout: r.layout });
      return true;
    },

    swapWidgets(a, b) {
      const { project } = get();
      const ia = project.widgets.findIndex((w) => w.id === a);
      const ib = project.widgets.findIndex((w) => w.id === b);
      if (ia < 0 || ib < 0 || ia === ib) return;
      const layout = swapLocal(ctxOf(project), a, b);
      if (!layout) {
        get().notify('고정된 위젯이거나, 바꾼 자리에서 최소 크기를 지킬 수 없어 교환하지 않았습니다.');
        return false;
      }
      const widgets = [...project.widgets];
      [widgets[ia], widgets[ib]] = [widgets[ib], widgets[ia]];
      commit({ ...project, widgets, layout });
      return true;
    },

    setPlacement(id, patch) {
      const { project } = get();
      const widgets = project.widgets.map((w) => (w.id === id ? { ...w, placement: { ...placementOf(w), ...patch } } : w));
      const next = { ...project, widgets };
      // 고정·크기 고정 전환은 배치를 바꾸지 않는다
      const onlyLocks = Object.keys(patch).every((k) => k === 'lockSize');
      if (onlyLocks) return commit(next);
      if (patch.pin !== undefined && Object.keys(patch).length === 1) {
        // 고정 위젯 끌어 옮기기: 새 자리가 다른 위젯과 겹치면 나머지를 다시 배치
        const re = withLayoutKeep(next);
        if (!re) return get().notify('그 위치에는 놓을 공간이 없습니다.');
        return commit(re);
      }
      const re = withLayoutKeep(next);
      if (!re) return get().notify('공간이 부족해 더 크게 만들 수 없습니다. 다른 위젯을 줄이거나 제거해 주세요.');
      const got = re.layout.items.find((i) => i.widgetId === id);
      if (patch.span && got && got.w * got.h < patch.span.w * patch.span.h * 0.85) get().notify('남은 공간이 부족해 가능한 크기까지만 키웠습니다.');
      commit(re);
    },

    togglePin(id) {
      const { project } = get();
      const item = project.layout.items.find((i) => i.widgetId === id);
      const g = project.layout.grid;
      const widgets = project.widgets.map((w) => {
        if (w.id !== id) return w;
        const p = placementOf(w);
        // 기본 영역 안에 있을 때만 고정할 수 있다(아래로 늘어난 영역은 고정 대상이 아님)
        if (p.pin || !item || item.y + item.h > g.baseRows) return { ...w, placement: { ...p, pin: null } };
        return { ...w, placement: { ...p, pin: { x: item.x, y: item.y, w: item.w, h: item.h, cols: g.cols, rows: g.baseRows } } };
      });
      commit({ ...project, widgets });
    },

    autoArrange() {
      const { project } = get();
      // 고정·크기 고정은 유지하고, 나머지는 처음부터 최적화
      // 여러 배치 후보를 만들어 평가하고, 기존 방식보다 뚜렷하게 나을 때만 다른 후보를 고른다
      const freed = project.widgets.map((w) => ({ ...w, placement: { ...placementOf(w), span: null } }));
      const r = smartLayout(freed, project.layoutMode, editArea(project), { prev: project.layout });
      const next = { ...project, widgets: r.widgets, layout: r.layout, layoutPreset: null };
      if (dropsWidgets(project, next)) return get().notify(KEEP_ALL_MESSAGE);
      commit(next);
    },

    loadProject(next) {
      commit(next);
      set({ selectedId: null });
    },

    setCapture(patch) {
      const { project } = get();
      commit({ ...project, capture: { ...project.capture, ...patch, custom: { ...project.capture.custom, ...patch.custom } } }, 'capture');
    },

    removeWidget(id) {
      const { project, selectedId } = get();
      if (!project.widgets.some((w) => w.id === id)) return;
      const widgets = project.widgets.filter((w) => w.id !== id);
      // 이웃이 빈 칸을 흡수. 안 되면 크기를 유지하며 다시 배치
      const local = removeLocal(ctxOf(project), id);
      const next = { ...project, widgets };
      commit(local ? { ...next, layout: local } : (withLayoutKeep(next) ?? withLayout(next)));
      if (selectedId === id) set({ selectedId: null });
      set({ selectedIds: get().selectedIds.filter((x) => x !== id) });
    },

    updateWidget(id, patch, coalesceKey) {
      const { project } = get();
      const widgets = project.widgets.map((w) => (w.id === id ? ({ ...w, ...patch, style: { ...w.style, ...patch.style } } as WidgetInstance) : w));
      const next = { ...project, widgets };
      // 중요도는 배치에 영향을 준다
      commit(patch.importance !== undefined ? (withLayoutKeep(next) ?? next) : next, coalesceKey);
    },

    updateWidgetData(id, data, coalesceKey) {
      const { project } = get();
      const widgets = project.widgets.map((w) => (w.id === id ? ({ ...w, data: { ...w.data, ...data } } as WidgetInstance) : w));
      commit({ ...project, widgets }, coalesceKey);
    },

    setLayoutMode(mode) {
      const { project } = get();
      if (project.layoutMode === mode && project.layout.mode === mode) return;
      const next = { ...project, layoutMode: mode };
      const laid = { ...next, layout: editLayout(next, { prev: project.layout }) };
      if (dropsWidgets(project, laid)) return get().notify(KEEP_ALL_MESSAGE);
      commit(laid);
    },

    relayout() {
      const { project } = get();
      const next = withLayout(project);
      if (dropsWidgets(project, next)) return get().notify(KEEP_ALL_MESSAGE);
      commit(next);
    },

    setProjectName(name) {
      commit({ ...get().project, name }, 'project-name');
    },

    updateDashboard(patch, coalesceKey) {
      const { project } = get();
      const next = { ...project, dashboard: { ...project.dashboard, ...patch } };
      // 간격·캔버스 크기가 바뀌면 칸이 달라지므로 크기를 최대한 유지하며 다시 배치. 들어가지 않으면 바꾸지 않는다
      const cur = currentStyle(project.dashboard);
      const nxt = { ...cur, ...patch.style };
      const geo = !!patch.style && (nxt.gap !== cur.gap || (nxt.canvas ?? 'hd') !== (cur.canvas ?? 'hd'));
      if (!geo) return commit(next, coalesceKey);
      const re = withLayoutKeep(next);
      if (!re) return get().notify('이 크기·간격으로는 지금 위젯이 모두 들어가지 않습니다. 위젯을 줄이거나 제거해 주세요.');
      commit(re, coalesceKey);
    },

    travel(steps) {
      for (let i = 0; i < Math.abs(steps); i++) (steps < 0 ? get().undo : get().redo)();
    },

    duplicateWidget(id) {
      const { project } = get();
      const i = project.widgets.findIndex((w) => w.id === id);
      if (i < 0) return;
      const src = project.widgets[i];
      const copy = { ...structuredClone(src), id: nextWidgetId(project.widgets), title: `${src.title} 사본`, placement: { ...(src.placement ?? { size: 'auto' }), pin: null } } as WidgetInstance;
      const placed = placeNew(ctxOf(project), copy, id);
      if (!placed) return get().notify(FULL_MESSAGE);
      const widgets = [...project.widgets];
      widgets.splice(i + 1, 0, copy);
      commit({ ...project, widgets, layout: placed.layout });
      set({ selectedId: copy.id, selectedIds: [copy.id] });
    },

    setTool(tool) {
      set({ tool });
    },

    upsertSource(source, coalesceKey) {
      const { project } = get();
      const list = project.dataSources ?? [];
      const stamped = { ...source, updatedAt: Date.now() };
      const dataSources = list.some((s) => s.id === source.id) ? list.map((s) => (s.id === source.id ? stamped : s)) : [...list, stamped];
      commit({ ...project, dataSources }, coalesceKey);
    },

    removeSource(id) {
      const { project } = get();
      const widgets = project.widgets.map((w) => (w.binding?.sourceId === id ? ({ ...boundWidget(w, project.dataSources), binding: null } as WidgetInstance) : w));
      commit({ ...project, widgets, dataSources: (project.dataSources ?? []).filter((s) => s.id !== id) });
    },

    addFromData(items) {
      const { project } = get();
      let cur = project;
      let fits = 0;
      // 대시보드가 이미 쓰는 통화 단위가 있고 그 단위로 읽을 수 있으면 그대로 쓴다(단위가 섞이지 않게)
      const units = project.widgets.map((w) => w.style.currencyUnit).filter(Boolean);
      const common = units.length ? units.sort((a, b) => units.filter((u) => u === b).length - units.filter((u) => u === a).length)[0] : null;
      const srcOf = (b: DataBinding) => project.dataSources?.find((s) => s.id === b.sourceId);
      for (const it of items) {
        const src = srcOf(it.binding);
        const unit = common && src && unitReadable(src, it.binding, common) ? common : it.currencyUnit;
        const base = newWidget(cur, it.type, unit ? { style: { currencyUnit: unit } } : {});
        const widget = boundWidget({ ...base, title: it.title, binding: it.binding } as WidgetInstance, cur.dataSources);
        const placed = placeWithIntent(ctxOf(cur), widget, { kind: 'auto' });
        if (!placed) break;
        cur = { ...cur, widgets: placed.widgets, layout: placed.layout };
        fits++;
      }
      if (fits < items.length) return { ok: false, fits };
      // 빈 캔버스였다면 차례로 끼워 넣은 결과 대신 지능형 배치로 전체를 한 번 고른다(첫 위젯이 화면을 독차지하지 않게)
      if (!project.widgets.length && cur.widgets.length > 1) {
        const r = smartLayout(cur.widgets, cur.layoutMode, editArea(cur));
        if (!r.layout.overflow.length) cur = { ...cur, widgets: r.widgets, layout: r.layout };
      }
      // 한 번의 실행 취소 단위
      commit(cur);
      const added = cur.widgets.filter((w) => !project.widgets.some((x) => x.id === w.id)).map((w) => w.id);
      set({ selectedId: added[0] ?? null, selectedIds: added.slice(0, 1) });
      return { ok: true, fits };
    },

    setBinding(widgetId, binding, coalesceKey) {
      const { project } = get();
      const widgets = project.widgets.map((w) => {
        if (w.id !== widgetId) return w;
        // 연결을 끊을 때는 지금 보이는 값을 그대로 남긴다
        if (!binding) return { ...boundWidget(w, project.dataSources), binding: null } as WidgetInstance;
        return { ...w, binding } as WidgetInstance;
      });
      commit({ ...project, widgets }, coalesceKey);
    },

    applyLayoutPreset(id) {
      const { project } = get();
      const fixed = project.widgets.filter((w) => w.placement?.pin || w.placement?.lockSize);
      if (fixed.length) {
        get().notify(`위치·크기를 고정한 위젯 ${fixed.length}개가 있어 틀을 적용하지 않았습니다. 고정을 풀거나 자동 배치를 사용하세요.`);
        return false;
      }
      const r = presetLayout(project.widgets, id, editArea(project), project.layoutMode);
      if (!r.layout) {
        get().notify(r.reason ?? '이 틀을 적용할 수 없습니다.');
        return false;
      }
      const at = new Map(r.layout.items.map((i) => [i.widgetId, i]));
      // 틀이 정한 크기를 희망 크기로 기록 → 이후 간격 변경·국소 편집에서도 모양이 유지된다
      const widgets = project.widgets.map((w) => {
        const it = at.get(w.id)!;
        return { ...w, placement: { ...placementOf(w), span: { w: it.w, h: it.h } } } as WidgetInstance;
      });
      commit({ ...project, widgets, layout: r.layout, layoutPreset: id });
      return true;
    },

    applyTheme(style, overwrite) {
      const { project } = get();
      const cur = currentStyle(project.dashboard);
      const nextStyle = { ...cur, ...style };
      let next: Project = { ...project, dashboard: { ...project.dashboard, style: nextStyle } };
      if (overwrite) next = { ...next, widgets: next.widgets.map((w) => (w.style.locked ? w : ({ ...w, style: { ...w.style, design: undefined, material: undefined } } as WidgetInstance))) };
      if (nextStyle.gap !== cur.gap || (nextStyle.canvas ?? 'hd') !== (cur.canvas ?? 'hd')) {
        const re = withLayoutKeep(next);
        if (!re) {
          get().notify('이 테마의 간격으로는 지금 위젯이 모두 들어가지 않아 적용하지 않았습니다.');
          return false;
        }
        next = re;
      }
      commit(next);
      return true;
    },

    openProject(p) {
      set({ project: p, past: [], future: [], lastCommit: null, selectedId: null, captureMode: false, workspaceMode: false, dataStudio: { open: false, sourceId: null } });
    },

    dataStudio: { open: false, sourceId: null },
    openDataStudio: (sourceId = null) => set({ dataStudio: { open: true, sourceId } }),
    closeDataStudio: () => set({ dataStudio: { open: false, sourceId: null } }),

    undo() {
      const { past, project, future, selectedId } = get();
      if (!past.length) return;
      const prev = past[past.length - 1];
      set({
        project: prev,
        past: past.slice(0, -1),
        future: [project, ...future],
        lastCommit: null,
        selectedId: selectedId && prev.widgets.some((w) => w.id === selectedId) ? selectedId : null,
      });
    },

    redo() {
      const { past, project, future, selectedId } = get();
      if (!future.length) return;
      const next = future[0];
      set({
        project: next,
        past: [...past, project],
        future: future.slice(1),
        lastCommit: null,
        selectedId: selectedId && next.widgets.some((w) => w.id === selectedId) ? selectedId : null,
      });
    },

    canUndo: () => get().past.length > 0,
    canRedo: () => get().future.length > 0,

    reset(project) {
      set({ project: project ?? demoProject(), past: [], future: [], lastCommit: null, selectedId: null });
    },

    select: (id) => set({ selectedId: id, selectedIds: id ? [id] : [] }),
    selectedIds: [],
    toggleSelect(id) {
      const { selectedIds, selectedId } = get();
      const has = selectedIds.includes(id);
      const next = has ? selectedIds.filter((x) => x !== id) : [...selectedIds, id];
      set({ selectedIds: next, selectedId: has ? (selectedId === id ? (next[next.length - 1] ?? null) : selectedId) : id });
    },
    preview: null,
    setPreview: (p) => set({ preview: p }),
    applyStyle(ids, patch) {
      const { project } = get();
      const set1 = new Set(ids);
      const widgets = project.widgets.map((w) => {
        if (!set1.has(w.id)) return w;
        const variant = patch.variant && getDefinition(w.type).variants.some((v) => v.id === patch.variant) ? patch.variant : w.variant;
        return { ...w, variant, style: { ...w.style, ...patch.style } } as WidgetInstance;
      });
      commit({ ...project, widgets });
      set({ preview: null });
    },
    styleClipboard: null,
    copyStyle(id) {
      const w = get().project.widgets.find((x) => x.id === id);
      if (!w) return;
      set({ styleClipboard: { type: w.type, variant: w.variant, style: structuredClone(w.style) } });
      get().notify('스타일을 복사했습니다. 다른 위젯을 고르고 ⌥⌘V(Ctrl+Alt+V)로 붙여 넣으세요.');
    },
    pasteStyle(ids) {
      const c = get().styleClipboard;
      if (!c || !ids.length) return;
      const { project } = get();
      const widgets = project.widgets.map((w) => {
        if (!ids.includes(w.id)) return w;
        // 금액 단위는 위젯의 데이터 의미이므로 그대로 둔다
        const { currencyUnit: _u, ...look } = c.style;
        void _u;
        return { ...w, variant: w.type === c.type ? c.variant : w.variant, style: { ...w.style, ...look } } as WidgetInstance;
      });
      commit({ ...project, widgets });
    },
    resetStyle(ids) {
      const { project } = get();
      const widgets = project.widgets.map((w) => {
        if (!ids.includes(w.id)) return w;
        const base = getDefinition(w.type).create();
        return { ...w, variant: base.variant, style: { ...base.style, currencyUnit: w.style.currencyUnit } } as WidgetInstance;
      });
      commit({ ...project, widgets });
    },
    removeWidgets(ids) {
      if (ids.length <= 1) return ids[0] ? get().removeWidget(ids[0]) : undefined;
      const { project } = get();
      const next = { ...project, widgets: project.widgets.filter((w) => !ids.includes(w.id)) };
      commit(withLayoutKeep(next) ?? withLayout(next));
      set({ selectedId: null, selectedIds: [] });
    },
    applyNumberFormat(f) {
      const { project } = get();
      const widgets = project.widgets.map((w) => {
        let n = w;
        if (f.currencyUnit) n = { ...n, style: { ...n.style, currencyUnit: f.currencyUnit } } as WidgetInstance;
        if (f.decimals !== undefined && n.binding) n = { ...n, binding: { ...n.binding, decimals: f.decimals } } as WidgetInstance;
        return n;
      });
      commit({ ...project, widgets });
    },

    resetAllStyles() {
      const { project } = get();
      const widgets = project.widgets.map((w) => (w.style.locked ? w : ({ ...w, style: { color: w.style.color, currencyUnit: w.style.currencyUnit } } as WidgetInstance)));
      commit({ ...project, widgets });
    },
    setCanvasMaterial(material, clearOverrides) {
      const { project } = get();
      const style = { ...currentStyle(project.dashboard), material };
      const widgets = clearOverrides ? project.widgets.map((w) => (w.style.locked || !w.style.material || w.style.material === 'auto' ? w : ({ ...w, style: { ...w.style, material: 'auto' } } as WidgetInstance))) : project.widgets;
      commit({ ...project, widgets, dashboard: { ...project.dashboard, style } });
    },
    toggleLibrary: () => set((s) => ({ libraryOpen: !s.libraryOpen })),
    toggleInspector: () => set((s) => ({ inspectorOpen: !s.inspectorOpen })),
    setZoom: (z) => set({ zoom: z }),
    setWorkspaceMode: (on) => set({ workspaceMode: on, selectedId: null }),
    setCaptureMode: (on) => set({ captureMode: on, selectedId: on ? get().selectedId : get().selectedId }),
  };
});
