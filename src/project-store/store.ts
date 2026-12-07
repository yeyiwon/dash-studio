// Project Store — 프로젝트 상태 + 실행 취소/다시 실행.
// 선택·패널·확대율 같은 편집기 UI 상태는 히스토리에 넣지 않는다.
import { create } from 'zustand';
import type { Importance, LayoutMode, Project, WidgetInstance, WidgetType } from '@/shared-types';
import { computeLayout } from '@/layout-engine';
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

  addWidget(type: WidgetType): string;
  removeWidget(id: string): void;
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
  return { ...p, layout: computeLayout(p.widgets, p.layoutMode) };
}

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

    addWidget(type) {
      const { project } = get();
      const def = getDefinition(type);
      const seed = def.create();
      const id = nextWidgetId(project.widgets);
      const widget = { id, type, importance: 2 as Importance, ...seed } as WidgetInstance;
      commit(withLayout({ ...project, widgets: [...project.widgets, widget] }));
      set({ selectedId: id });
      return id;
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
      commit({ ...project, dashboard: { ...project.dashboard, ...patch } }, coalesceKey);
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
