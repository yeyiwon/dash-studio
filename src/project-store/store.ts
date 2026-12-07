// Project Store — 프로젝트 상태 + 실행 취소/다시 실행.
// 선택·패널·확대율 같은 편집기 UI 상태는 히스토리에 넣지 않는다.
import { create } from 'zustand';
import type { CaptureSettings, Importance, LayoutMode, Project, SizeClass, WidgetInstance, WidgetPlacement, WidgetType } from '@/shared-types';
import { autoOrder, insertionIndex } from '@/layout-engine';
import { editLayout } from '@/canvas';
import { getDefinition } from '@/widgets/registry';
import { demoProject } from './demo';

const HISTORY_LIMIT = 100;
const COALESCE_MS = 700;

interface UiState {
  selectedId: string | null;
  libraryOpen: boolean;
  inspectorOpen: boolean;
  zoom: number | 'fit';
  captureMode: boolean;
}

interface StoreState extends UiState {
  project: Project;
  past: Project[];
  future: Project[];
  lastCommit: { key: string; at: number } | null;

  addWidget(type: WidgetType, opts?: { variant?: string; size?: SizeClass }): string;
  removeWidget(id: string): void;
  /** 순서를 바꾼다(드래그). 순서가 곧 배치 우선순위다 */
  moveWidget(id: string, toIndex: number): void;
  swapWidgets(a: string, b: string): void;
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
  canUndo(): boolean;
  canRedo(): boolean;
  reset(project?: Project): void;

  select(id: string | null): void;
  toggleLibrary(): void;
  toggleInspector(): void;
  setZoom(z: number | 'fit'): void;
  setCaptureMode(on: boolean): void;
}

function nextWidgetId(widgets: WidgetInstance[]): string {
  let max = 0;
  for (const w of widgets) {
    const n = Number(w.id.replace(/^w-/, ''));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `w-${max + 1}`;
}

function withLayout(p: Project): Project {
  return { ...p, layout: editLayout(p) };
}

const placementOf = (w: WidgetInstance): WidgetPlacement => w.placement ?? { size: 'auto' };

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

    addWidget(type, opts = {}) {
      const { project } = get();
      const def = getDefinition(type);
      const seed = def.create();
      const id = nextWidgetId(project.widgets);
      const widget = {
        id,
        type,
        importance: 2 as Importance,
        ...seed,
        variant: opts.variant && def.variants.some((v) => v.id === opts.variant) ? opts.variant : seed.variant,
        placement: { size: opts.size ?? 'auto' },
      } as WidgetInstance;
      const widgets = [...project.widgets];
      widgets.splice(insertionIndex(widgets, widget), 0, widget);
      commit(withLayout({ ...project, widgets }));
      set({ selectedId: id });
      return id;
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
      commit(withLayout({ ...project, widgets }));
    },

    swapWidgets(a, b) {
      const { project } = get();
      const ia = project.widgets.findIndex((w) => w.id === a);
      const ib = project.widgets.findIndex((w) => w.id === b);
      if (ia < 0 || ib < 0 || ia === ib) return;
      const widgets = [...project.widgets];
      [widgets[ia], widgets[ib]] = [widgets[ib], widgets[ia]];
      commit(withLayout({ ...project, widgets }));
    },

    setPlacement(id, patch) {
      const { project } = get();
      const widgets = project.widgets.map((w) => (w.id === id ? { ...w, placement: { ...placementOf(w), ...patch } } : w));
      commit(withLayout({ ...project, widgets }));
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
      commit(withLayout({ ...project, widgets }));
    },

    autoArrange() {
      const { project } = get();
      const widgets = autoOrder(project.widgets).map((w) => ({ ...w, placement: { size: placementOf(w).size } }));
      commit(withLayout({ ...project, widgets }));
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
      commit(withLayout({ ...project, widgets: project.widgets.filter((w) => w.id !== id) }));
      if (selectedId === id) set({ selectedId: null });
    },

    updateWidget(id, patch, coalesceKey) {
      const { project } = get();
      const widgets = project.widgets.map((w) => (w.id === id ? ({ ...w, ...patch, style: { ...w.style, ...patch.style } } as WidgetInstance) : w));
      const next = { ...project, widgets };
      // 중요도는 배치에 영향을 준다
      commit(patch.importance !== undefined ? withLayout(next) : next, coalesceKey);
    },

    updateWidgetData(id, data, coalesceKey) {
      const { project } = get();
      const widgets = project.widgets.map((w) => (w.id === id ? ({ ...w, data: { ...w.data, ...data } } as WidgetInstance) : w));
      commit({ ...project, widgets }, coalesceKey);
    },

    setLayoutMode(mode) {
      const { project } = get();
      if (project.layoutMode === mode && project.layout.mode === mode) return;
      commit(withLayout({ ...project, layoutMode: mode }));
    },

    relayout() {
      const { project } = get();
      commit(withLayout(project));
    },

    setProjectName(name) {
      commit({ ...get().project, name }, 'project-name');
    },

    updateDashboard(patch, coalesceKey) {
      const { project } = get();
      const next = { ...project, dashboard: { ...project.dashboard, ...patch } };
      // 간격이 바뀌면 칸 크기가 달라지므로 다시 배치한다
      commit(patch.style && patch.style.gap !== project.dashboard.style?.gap ? withLayout(next) : next, coalesceKey);
    },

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

    select: (id) => set({ selectedId: id }),
    toggleLibrary: () => set((s) => ({ libraryOpen: !s.libraryOpen })),
    toggleInspector: () => set((s) => ({ inspectorOpen: !s.inspectorOpen })),
    setZoom: (z) => set({ zoom: z }),
    setCaptureMode: (on) => set({ captureMode: on, selectedId: on ? get().selectedId : get().selectedId }),
  };
});
