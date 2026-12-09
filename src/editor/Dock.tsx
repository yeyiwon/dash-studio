'use client';
// 편집 조작 체계: History Capsule(작업 기록) · Floating Dock(핵심 도구). 캔버스 위에 떠 있고 결과물(PNG)에는 들어가지 않는다.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useProjectStore } from '@/project-store/store';
import type { LayoutMode, Project } from '@/shared-types';
import { COLLECTIONS } from '@/design-system';
import { CATEGORY_HINT, WIDGET_CATEGORIES, WIDGET_ORDER, WIDGET_REGISTRY } from '@/widgets/registry';
import { useCapacity } from './useCapacity';
import { FULL_MESSAGE } from '@/project-store/store';
import { INTENT_LABELS, type Intent } from '@/layout-engine/intelligent';

const press = { scale: 0.92 };
const spring = { type: 'spring', stiffness: 520, damping: 32, mass: 0.7 } as const;

// ── 아이콘 (18px 기준 · 1.6 stroke) ─────────────────────────
const I = {
  // 실행 취소·다시 실행: 되돌아 감기는 화살표 (뒤로가기 꺾쇠와 다른 모양)
  undo: <path d="M6.8 4.2L3.5 7.5l3.3 3.3M3.8 7.5h6.7a4 4 0 014 4v1.8" />,
  redo: <path d="M11.2 4.2l3.3 3.3-3.3 3.3M14.2 7.5H7.5a4 4 0 00-4 4v1.8" />,
  history: <path d="M3.5 9a5.5 5.5 0 105.5-5.5A5.6 5.6 0 004.6 6M3.5 3.5V6.5h3M9 6v3.2l2.2 1.4" />,
  select: <path d="M5 3.5l9 5-4 1.2L8.6 14 5 3.5z" />,
  hand: <path d="M6.5 9V4.6a1.1 1.1 0 012.2 0V8.5m0-.5V3.6a1.1 1.1 0 012.2 0V8.5m0-.3V4.6a1.1 1.1 0 012.2 0v5.6c0 2.8-2 4.8-4.6 4.8-1.7 0-2.8-.8-3.7-2.1L3.4 9.8a1.1 1.1 0 011.8-1.3L6.5 10" />,
  plus: <path d="M9 4v10M4 9h10" />,
  layout: <path d="M3.5 3.5h5v6h-5zM10.5 3.5h4v3h-4zM10.5 8.5h4v6h-4zM3.5 11.5h5v3h-5z" />,
  design: <path d="M9 3.5a5.5 5.5 0 100 11c.9 0 1.3-.6 1.3-1.2 0-.8-.7-1-.7-1.8 0-.6.5-1 1.1-1h1.6a2.2 2.2 0 002.2-2.2c0-2.7-2.5-4.8-5.5-4.8zM6 8.2h.01M8 6h.01M11 6.2h.01" />,
  minus: <path d="M4 9h10" />,
  capture: <path d="M3.5 6.5v-3h3M11.5 3.5h3v3M14.5 11.5v3h-3M6.5 14.5h-3v-3" />,
  check: <path d="M4 9.5l3 3 7-7.5" />,
};
function Icon({ d, size = 18 }: { d: React.ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {d}
    </svg>
  );
}

// ── 작업 기록: 연속된 두 상태를 비교해 사람이 읽을 이름을 붙인다 ─────────
export function describeChange(a: Project, b: Project): string {
  if (a.id !== b.id) return `프로젝트: ${b.name}`;
  if (a.name !== b.name) return '이름 변경';
  if (a.widgets.length < b.widgets.length) {
    const added = b.widgets.find((w) => !a.widgets.some((x) => x.id === w.id));
    return `${added ? WIDGET_REGISTRY[added.type].label : '위젯'} 추가`;
  }
  if (a.widgets.length > b.widgets.length) {
    const gone = a.widgets.find((w) => !b.widgets.some((x) => x.id === w.id));
    return `${gone?.title ?? '위젯'} 삭제`;
  }
  if (a.layoutMode !== b.layoutMode) return `배치: ${({ balanced: '균형', hero: '강조', compact: '밀집' } as const)[b.layoutMode]}`;
  if (a.widgets.map((w) => w.id).join() !== b.widgets.map((w) => w.id).join()) return '순서 변경';
  for (let i = 0; i < a.widgets.length; i++) {
    const x = a.widgets[i];
    const y = b.widgets[i];
    if (x === y) continue;
    if (JSON.stringify(x.placement) !== JSON.stringify(y.placement)) return y.placement?.pin && !x.placement?.pin ? `${y.title} 고정` : `${y.title} 크기`;
    if (x.variant !== y.variant || JSON.stringify(x.style) !== JSON.stringify(y.style)) return `${y.title} 디자인`;
    if (x.title !== y.title) return '제목 변경';
    if (JSON.stringify(x.binding ?? null) !== JSON.stringify(y.binding ?? null)) return y.binding && !x.binding ? `${y.title} 데이터 연결` : !y.binding ? `${y.title} 연결 해제` : `${y.title} 연결 설정`;
    return `${y.title} 데이터`;
  }
  if (a.dataSources !== b.dataSources) {
    const n = (a.dataSources ?? []).length;
    const m = (b.dataSources ?? []).length;
    const changed = (b.dataSources ?? []).find((s) => !(a.dataSources ?? []).includes(s));
    return m > n ? `데이터 추가: ${changed?.name ?? ''}` : m < n ? '데이터 삭제' : `데이터 수정: ${changed?.name ?? ''}`;
  }
  if (JSON.stringify(a.dashboard.style) !== JSON.stringify(b.dashboard.style)) return '캔버스 테마';
  if (JSON.stringify(a.dashboard) !== JSON.stringify(b.dashboard)) return '대시보드 정보';
  if (JSON.stringify(a.capture) !== JSON.stringify(b.capture)) return '출력 비율';
  return '변경';
}

/** 버튼에서 자라나듯 열리는 팝오버 (같은 자리에서 연속적으로 확장) */
function Pop({ open, children, align = 'center', placement = 'top', testId }: { open: boolean; children: React.ReactNode; align?: 'left' | 'center'; placement?: 'top' | 'bottom'; testId?: string }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className={`ds-pop ${placement} ${align}`}
          data-testid={testId}
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, borderRadius: 999, filter: 'blur(4px)' }}
          animate={{ opacity: 1, scale: 1, borderRadius: 16, filter: 'blur(0px)' }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.7, borderRadius: 999, filter: 'blur(3px)', transition: { duration: 0.14 } }}
          transition={spring}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  // 닫기 함수는 ref로 들고 있어 리스너를 다시 달지 않는다 — Escape 처리 중 다른 핸들러가 다시 그리게 해도
  // 리스너가 떼였다 다시 붙으며 그 Escape를 놓치는 일이 없다
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    // 캔버스의 '넣을 위치' 영역을 누를 때는 추가 메뉴를 닫지 않는다
    const h = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && !(e.target as Element).closest?.('[data-place-zone]') && closeRef.current();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('pointerdown', h);
    window.addEventListener('keydown', k);
    return () => {
      window.removeEventListener('pointerdown', h);
      window.removeEventListener('keydown', k);
    };
  }, [open]);
  return ref;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl+';

// ── History Capsule ──────────────────────────────────────
export function HistoryCapsule() {
  const past = useProjectStore((s) => s.past);
  const future = useProjectStore((s) => s.future);
  const project = useProjectStore((s) => s.project);
  const { undo, redo, travel } = useProjectStore.getState();
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  // 시간순 목록: 과거 … 현재 … (되돌린) 미래
  const states = [...past, project, ...[...future].reverse()];
  const cur = past.length;
  const items = states.slice(1).map((st, i) => ({ label: describeChange(states[i], st), step: i + 1 - cur }));
  const shown = items.slice(-12).reverse();
  return (
    <div className="ds-history" ref={ref} role="group" aria-label="작업 기록">
      <motion.button whileTap={press} className="hbtn" onClick={undo} disabled={!past.length} title={`실행 취소 (${MOD}Z)`} aria-label="실행 취소" data-testid="undo">
        <Icon d={I.undo} />
      </motion.button>
      <motion.button whileTap={press} className="hbtn" onClick={redo} disabled={!future.length} title={`다시 실행 (${isMac ? '⇧⌘Z' : 'Ctrl+Y'})`} aria-label="다시 실행" data-testid="redo">
        <Icon d={I.redo} />
      </motion.button>
      <span className="sep" />
      <motion.button whileTap={press} className="hbtn count" onClick={() => setOpen((v) => !v)} aria-expanded={open} title="작업 기록" aria-label="작업 기록 보기" data-testid="history-open">
        <Icon d={I.history} size={16} />
        <span>{past.length}</span>
      </motion.button>
      <Pop open={open} placement="bottom" align="left" testId="history-list">
        <div className="ds-hist-list">
          <b>작업 기록</b>
          {shown.length ? (
            shown.map((it, k) => (
              <button
                key={k}
                className={it.step === 0 ? 'cur' : it.step > 0 ? 'future' : undefined}
                onClick={() => {
                  travel(it.step);
                }}
                data-testid={`history-item-${k}`}
              >
                <i>{it.step === 0 ? <Icon d={I.check} size={14} /> : null}</i>
                <span>{it.label}</span>
                <em>{it.step === 0 ? '현재' : it.step > 0 ? '되돌림' : `${-it.step}단계 전`}</em>
              </button>
            ))
          ) : (
            <p>아직 기록이 없습니다</p>
          )}
          <small>
            {MOD}Z 실행 취소 · {isMac ? '⇧⌘Z' : 'Ctrl+Y'} 다시 실행
          </small>
        </div>
      </Pop>
    </div>
  );
}

// ── 배치 의도: 위젯을 어디쯤 넣을지 (기본 자동). 세부 위치와 크기는 엔진이 정한다 ──
function PlaceIntentBar() {
  const intent = useProjectStore((s) => s.placeIntent);
  const selectedId = useProjectStore((s) => s.selectedId);
  const target = useProjectStore((s) => ('target' in s.placeIntent ? s.project.widgets.find((w) => w.id === (s.placeIntent as { target: string }).target) : null) ?? (s.selectedId ? s.project.widgets.find((w) => w.id === s.selectedId) : null));
  const set = (i: Intent) => useProjectStore.getState().setPlaceIntent(i);
  const tid = target?.id ?? selectedId;
  return (
    <div className="ds-intent" role="radiogroup" aria-label="넣을 위치" data-testid="place-intent">
      <span>넣을 위치</span>
      <div>
        {INTENT_LABELS.map((l) => (
          <button key={l.kind} role="radio" aria-checked={intent.kind === l.kind} onClick={() => set({ kind: l.kind } as Intent)} data-testid={`intent-${l.kind}`}>
            {l.label}
          </button>
        ))}
      </div>
      {tid ? (
        <div className="rel">
          <em title={target?.title}>‘{(target?.title ?? '').slice(0, 10)}’</em>
          {(['before', 'near', 'after'] as const).map((k) => (
            <button key={k} role="radio" aria-checked={intent.kind === k} onClick={() => set({ kind: k, target: tid })} data-testid={`intent-${k}`}>
              {k === 'before' ? '앞' : k === 'near' ? '옆' : '뒤'}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// ── Floating Dock ────────────────────────────────────────
const LAYOUTS: { id: LayoutMode; label: string; hint: string }[] = [
  { id: 'balanced', label: '균형', hint: '중요도와 비율을 고르게' },
  { id: 'hero', label: '강조', hint: '핵심 위젯을 크게' },
  { id: 'compact', label: '밀집', hint: '정보 밀도를 높게' },
];

export function FloatingDock({ scale, onZoom, onFit }: { scale: number; onZoom: (dir: 1 | -1) => void; onFit: () => void }) {
  const tool = useProjectStore((s) => s.tool);
  const mode = useProjectStore((s) => s.project.layoutMode);
  const collection = useProjectStore((s) => s.project.dashboard.style?.collection ?? 'pearl');
  const st = useProjectStore.getState();
  const [menu, setMenu] = useState<null | 'design'>(null);
  const ref = useOutside(menu !== null, () => setMenu(null));
  const addOpen = useProjectStore((s) => s.addOpen);
  const cap = useCapacity();
  useEffect(() => {
    // 우클릭 메뉴의 '옆에 추가' 등에서 추가 패널을 연다
    const open = () => useProjectStore.getState().setAddOpen(true);
    window.addEventListener('ds:open-add', open);
    return () => window.removeEventListener('ds:open-add', open);
  }, []);

  return (
    <motion.div className="ds-dock" ref={ref} role="toolbar" aria-label="편집 도구" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={spring}>
      <div className="grp seg" role="radiogroup" aria-label="도구">
        {(['select', 'hand'] as const).map((t) => (
          <motion.button
            key={t}
            whileTap={press}
            role="radio"
            aria-checked={tool === t}
            className={tool === t ? 'on' : undefined}
            onClick={() => st.setTool(t)}
            title={t === 'select' ? '선택 · 이동 (V)' : '화면 이동 (H, Space 누른 채 드래그)'}
            aria-label={t === 'select' ? '선택 도구' : '손 도구'}
            data-testid={`tool-${t}`}
          >
            <Icon d={t === 'select' ? I.select : I.hand} />
          </motion.button>
        ))}
      </div>
      <div className="grp rel">
        <motion.button
          whileTap={press}
          className={`add${addOpen ? ' on' : ''}${cap.any ? '' : ' full'}`}
          onClick={() => (cap.any || addOpen ? (setMenu(null), st.setAddOpen(!addOpen)) : st.notify(FULL_MESSAGE))}
          aria-expanded={addOpen}
          aria-disabled={!cap.any}
          title={cap.any ? '위젯 추가' : FULL_MESSAGE}
          data-testid="dock-add"
          data-full={!cap.any}
        >
          <Icon d={I.plus} />
          <span>{cap.any ? '위젯' : '공간 부족'}</span>
        </motion.button>
      </div>
      <div className="grp" role="group" aria-label="자동 배치">
        <div className="seg">
          {LAYOUTS.map((l) => (
            <motion.button key={l.id} whileTap={press} aria-pressed={mode === l.id} className={`txt${mode === l.id ? ' on' : ''}`} onClick={() => st.setLayoutMode(l.id)} title={`${l.label} 배치 — ${l.hint}`} data-testid={`layout-${l.id}`}>
              {l.label}
            </motion.button>
          ))}
        </div>
        <motion.button whileTap={press} onClick={() => st.autoArrange()} title="직접 바꾼 순서·크기·고정을 풀고 처음부터 자동 배치" aria-label="자동 정렬" data-testid="auto-arrange">
          <Icon d={I.layout} />
        </motion.button>
      </div>
      <div className="grp rel">
        <motion.button whileTap={press} className={menu === 'design' ? 'on' : undefined} onClick={() => (st.setAddOpen(false), setMenu(menu === 'design' ? null : 'design'))} aria-expanded={menu === 'design'} title="캔버스 기본 디자인" aria-label="디자인" data-testid="dock-design">
          <Icon d={I.design} />
        </motion.button>
        <Pop open={menu === 'design'} testId="dock-design-menu">
          <div className="ds-dock-design">
            <button className="ds-dock-studio" onClick={() => (setMenu(null), window.dispatchEvent(new CustomEvent('ds:open-design')))} data-testid="open-design-studio">
              <b>레이아웃 틀 · 테마 · 밀도</b>
              <span>지금 대시보드로 미리 보고 고르기</span>
            </button>
            <b>캔버스 기본 컬렉션</b>
            <p>디자인을 따로 고르지 않은 위젯에 적용됩니다</p>
            {COLLECTIONS.map((c) => (
              <button
                key={c.id}
                aria-pressed={collection === c.id}
                className={`c-${c.id}`}
                onClick={() => st.updateDashboard({ style: { ...{ background: 'pearl', radius: 22, gap: 24, numberStyle: 'semibold' as const }, ...st.project.dashboard.style, collection: c.id } })}
                data-testid={`dock-collection-${c.id}`}
              >
                <i />
                <span>
                  <b>{c.label}</b>
                  {c.description}
                </span>
              </button>
            ))}
          </div>
        </Pop>
      </div>
      <div className="grp" role="group" aria-label="확대 및 축소">
        <motion.button whileTap={press} onClick={() => onZoom(-1)} aria-label="축소" data-testid="zoom-out">
          <Icon d={I.minus} />
        </motion.button>
        <motion.button whileTap={press} className="pct" onClick={onFit} title="화면에 맞추기" data-testid="zoom-fit">
          {Math.round(scale * 100)}%
        </motion.button>
        <motion.button whileTap={press} onClick={() => onZoom(1)} aria-label="확대" data-testid="zoom-in">
          <Icon d={I.plus} />
        </motion.button>
      </div>
      <div className="grp">
        <motion.button whileTap={press} className="txt" onClick={() => st.setCaptureMode(true)} title="캡처 모드" data-testid="dock-capture">
          <Icon d={I.capture} />
          <span>다운로드</span>
        </motion.button>
      </div>
    </motion.div>
  );
}

/**
 * 위젯 추가 패널 — 편집 영역 왼쪽에 붙는다. 열려 있는 동안 캔버스는 패널 오른쪽 공간에 맞춰 줄어들어
 * 캔버스 위 '넣을 위치' 영역을 가리지 않는다.
 */
export const ADD_PANEL_W = 288;

export function AddPanel() {
  const open = useProjectStore((s) => s.addOpen);
  const cap = useCapacity();
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && useProjectStore.getState().setAddOpen(false);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  if (!open) return null;
  const st = useProjectStore.getState();
  return (
    <aside className="ds-addpanel" data-place-zone="" data-testid="dock-add-menu" aria-label="위젯 추가">
      <header>
        <b>위젯 추가</b>
        <span>보여 줄 내용을 고르세요 · 넣을 위치는 캔버스에서 고릅니다</span>
        <button className="ds-icon" onClick={() => st.setAddOpen(false)} aria-label="닫기" data-testid="add-close">
          ×
        </button>
      </header>
      <PlaceIntentBar />
      <div className="ds-dock-add" onMouseLeave={() => st.previewAdd(null)}>
        {WIDGET_CATEGORIES.map((c) => (
          <section key={c} className="ds-add-group" aria-label={c}>
            <h4>
              {c}
              <span>{CATEGORY_HINT[c]}</span>
            </h4>
            <div>
              {WIDGET_ORDER.filter((t) => WIDGET_REGISTRY[t].category === c).map((t) => (
                <button
                  key={t}
                  disabled={!cap.can[t]}
                  title={cap.can[t] ? `${WIDGET_REGISTRY[t].description} · 가리키면 캔버스에 들어갈 자리를 보여 줍니다` : '이 위젯이 들어갈 공간이 없습니다'}
                  onMouseEnter={() => st.previewAdd(t)}
                  onFocus={() => st.previewAdd(t)}
                  onClick={(e) => {
                    st.setAddOpen(false);
                    // 바로 추가(한 번). 디자인을 먼저 고르고 싶으면 Shift+클릭 또는 왼쪽 갤러리
                    if (e.shiftKey) window.dispatchEvent(new CustomEvent('ds:open-gallery', { detail: { type: t } }));
                    else st.addWidget(t);
                  }}
                  data-testid={`dock-add-${t}`}
                >
                  <b>{WIDGET_REGISTRY[t].label}</b>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      <p className="ds-add-foot">가리키면 캔버스에 들어갈 자리가 보입니다. 누르면 추가됩니다.</p>
    </aside>
  );
}
