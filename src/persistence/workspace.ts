// Workspace — 어떤 화면(My Studio / 편집기)인지, 지금 프로젝트의 저장 상태, 자동 저장.
import { create } from 'zustand';
import type { ColorKey, Project, WidgetType } from '@/shared-types';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import { ACCENTS, COLLECTIONS } from '@/design-system';
import { DEFAULT_STYLE, DESIGN_THEMES } from '@/theme-engine';
import { useProjectStore } from '@/project-store/store';
import { TEMPLATES, corporateDemo } from '@/project-store/templates';
import { cloneProject, getProject, listProjects, sanitizeProject, saveProject, uid, validateProject } from './index';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface WorkspaceState {
  screen: 'loading' | 'studio' | 'editor' | 'start';
  save: { state: SaveState; at: number | null; message?: string };
  boot(): Promise<void>;
  goStudio(): void;
  open(id: string): Promise<boolean>;
  /** 새 프로젝트를 저장하고 연다 (기존 프로젝트는 건드리지 않는다) */
  create(p: Project): Promise<void>;
  /** 지금 상태를 즉시 저장 */
  flush(): Promise<void>;
  /**
   * 페이지를 떠날 때: 비동기 저장(IndexedDB)이 끝나기 전에 탭이 닫힐 수 있으므로
   * 아직 저장 안 된 변경을 동기식 저장소(localStorage)에 잠시 적어 둔다. 다음 실행 때 복구한다.
   */
  flushSync(): void;
}

const AUTOSAVE_MS = 450;
const PENDING = 'ds:pending';

/** 지난번에 저장을 마치지 못한 변경이 있으면 꺼낸다 (한 번 쓰고 지운다) */
function takePending(id: string): Project | null {
  try {
    const raw = localStorage.getItem(PENDING);
    if (!raw) return null;
    const v = JSON.parse(raw) as { id: string; project: Project };
    if (v.id !== id) return null;
    localStorage.removeItem(PENDING);
    return v.project;
  } catch {
    return null;
  }
}
let timer: ReturnType<typeof setTimeout> | null = null;
let lastSaved: Project | null = null;
let unsub: (() => void) | null = null;

const setHash = (h: string) => {
  if (typeof window !== 'undefined' && window.location.hash !== h) history.replaceState(null, '', `${window.location.pathname}${h}`);
};

export const useWorkspace = create<WorkspaceState>((set, get) => {
  async function persist(p: Project) {
    set({ save: { state: 'saving', at: get().save.at } });
    try {
      await saveProject(p);
      lastSaved = p;
      // 저장하는 사이 다른 프로젝트로 바뀌었으면 상태를 덮지 않는다
      if (useProjectStore.getState().project.id === p.id) set({ save: { state: 'saved', at: Date.now() } });
    } catch (e) {
      // 저장 실패는 숨기지 않는다
      const msg = e instanceof Error ? e.message : String(e);
      set({ save: { state: 'error', at: get().save.at, message: /quota/i.test(msg) ? '저장 공간이 부족합니다. 큰 이미지나 데이터를 줄이거나 백업 후 다른 프로젝트를 삭제해 주세요.' : msg } });
    }
  }

  function watch() {
    unsub?.();
    unsub = useProjectStore.subscribe((s, prev) => {
      if (s.project === prev.project || s.project === lastSaved || get().screen !== 'editor') return;
      if (s.project.id !== prev.project.id) return; // 프로젝트 전환은 저장 대상이 아니다
      set({ save: { state: 'saving', at: get().save.at } });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => persist(useProjectStore.getState().project), AUTOSAVE_MS);
    });
  }

  function show(p: Project) {
    lastSaved = p;
    useProjectStore.getState().openProject(p);
    set({ screen: 'editor', save: { state: 'saved', at: p.updatedAt ?? Date.now() } });
    setHash(`#/p/${p.id}`);
    try {
      localStorage.setItem('ds:last', p.id);
    } catch {}
  }

  return {
    screen: 'loading',
    save: { state: 'idle', at: null },

    async boot() {
      watch();
      try {
        const params = new URLSearchParams(window.location.search);
        const tpl = TEMPLATES.find((t) => t.id === params.get('template'));
        if (tpl) {
          // 템플릿 링크는 언제나 새 프로젝트로 연다
          history.replaceState(null, '', window.location.pathname);
          return get().create({ ...tpl.make(), id: uid('p') });
        }
        const add = params.get('add');
        if (add && add in WIDGET_REGISTRY) {
          // 컬렉션 페이지의 '이 디자인으로 시작': 빈 대시보드에 위젯 하나를 그 디자인으로 넣어 연다
          history.replaceState(null, '', window.location.pathname);
          const design = COLLECTIONS.find((c) => c.id === params.get('design'));
          const blank = TEMPLATES.find((t) => t.id === 'blank')!.make();
          const p: Project = design
            ? { ...blank, dashboard: { ...blank.dashboard, style: { ...(DESIGN_THEMES.find((t) => t.style.collection === design.id)?.style ?? blank.dashboard.style ?? DEFAULT_STYLE), collection: design.id } } }
            : blank;
          await get().create({ ...p, id: uid('p') });
          const type = add as WidgetType;
          const variant = params.get('variant') ?? undefined;
          const color = params.get('color') as ColorKey | null;
          const ok = WIDGET_REGISTRY[type].variants.some((v) => v.id === variant);
          useProjectStore.getState().addWidget(type, { variant: ok ? variant : undefined, style: color && ACCENTS.some((a) => a.key === color) ? { color } : undefined });
          return;
        }
        const m = window.location.hash.match(/^#\/p\/(.+)$/);
        if (m && (await get().open(decodeURIComponent(m[1])))) return;
        if (window.location.hash === '#/studio') return get().goStudio();
        const list = await listProjects();
        // 처음 온 사람(프로젝트 없음)이나 ?start 링크: 시작 방법 고르기. 이미 쓰던 사람은 바로 마지막 프로젝트로
        let skip = false;
        try {
          skip = localStorage.getItem('ds:skip-start') === '1';
        } catch {}
        if (params.has('start') || (!list.length && !skip)) {
          history.replaceState(null, '', window.location.pathname);
          return set({ screen: 'start' });
        }
        if (!list.length) return get().create({ ...corporateDemo(), id: uid('p') });
        let last: string | null = null;
        try {
          last = localStorage.getItem('ds:last');
        } catch {}
        const rec = list.find((r) => r.id === last) ?? list[0];
        if (!(await get().open(rec.id))) show(rec.project);
      } catch (e) {
        // 저장소를 쓸 수 없어도 편집은 할 수 있게 하고, 저장되지 않는다는 사실을 알린다
        useProjectStore.getState().openProject({ ...corporateDemo(), id: uid('p') });
        set({ screen: 'editor', save: { state: 'error', at: null, message: `로컬 저장소를 열 수 없어 저장되지 않습니다 — ${e instanceof Error ? e.message : String(e)}` } });
      }
    },

    goStudio() {
      void get().flush();
      useProjectStore.getState().setCaptureMode(false);
      set({ screen: 'studio' });
      setHash('#/studio');
    },

    async open(id) {
      await get().flush();
      const rec = await getProject(id);
      if (!rec) return false;
      const pending = takePending(id);
      if (pending && validateProject(pending) === null) {
        // 저장 직전에 페이지를 떠난 변경을 되살려 저장한다
        const saved = await saveProject(sanitizeProject(pending));
        show(saved.project);
        return true;
      }
      show(rec.project);
      return true;
    },

    async create(p) {
      await get().flush();
      try {
        const rec = await saveProject(p);
        show(rec.project);
      } catch (e) {
        show(p);
        set({ save: { state: 'error', at: null, message: e instanceof Error ? e.message : String(e) } });
      }
    },

    flushSync() {
      const p = useProjectStore.getState().project;
      if (!timer || p === lastSaved || get().screen !== 'editor') return;
      try {
        localStorage.setItem(PENDING, JSON.stringify({ id: p.id, at: Date.now(), project: p }));
      } catch {
        // 너무 크면(이미지가 많은 프로젝트) 적지 못한다 — 비동기 저장이 끝나기를 기대할 수밖에 없다
      }
      void get().flush();
    },

    async flush() {
      if (!timer) return;
      clearTimeout(timer);
      timer = null;
      const p = useProjectStore.getState().project;
      if (p !== lastSaved) await persist(p);
    },
  };
});

/** 템플릿·프로젝트 복제로 새 프로젝트 만들기 */
export const createFrom = (p: Project, name?: string) => useWorkspace.getState().create(cloneProject(p, name));
