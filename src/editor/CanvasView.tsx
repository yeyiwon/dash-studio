'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Onboarding } from './Onboarding';
import { ContextMenu, DesignPopover, TitleEditor } from './StyleTools';
import type { WidgetType } from '@/shared-types';
import { motion, useReducedMotion } from 'motion/react';
import { PlaceZones } from './PlaceZones';
import { useProjectStore } from '@/project-store/store';
import { DashboardRenderer } from '@/dashboard-renderer/DashboardRenderer';
import { cellRect, swapLocal, type GridFrame } from '@/layout-engine';
import { moveWithIntent } from '@/layout-engine/intelligent';
import type { Intent } from '@/layout-engine/quality';
import { editArea } from '@/canvas';
import { frameFor, resolveView } from '@/canvas';
import { resolveTheme } from '@/theme-engine';
import { getDefinition } from '@/widgets/registry';
import { SIZE_CLASS, SIZE_CLASS_ORDER } from '@/widgets/meta';
import type { LayoutItem, LayoutResult } from '@/shared-types';
import { LAYOUT_LABEL } from './Toolbar';
import { ADD_PANEL_W, AddPanel, FloatingDock, HistoryCapsule } from './Dock';
import { DRAG_MIME, pushRecent } from './WidgetLibrary';

const QUICK: { type: WidgetType; variant?: string; label: string; icon: string }[] = [
  { type: 'kpi', label: '핵심 숫자', icon: 'M4 18V6m0 12h16M8 14l3-3 3 2 5-6' },
  { type: 'bar', variant: 'pill', label: '막대', icon: 'M6 19V11m6 8V5m6 14v-6' },
  { type: 'area', variant: 'smooth', label: '추이', icon: 'M3 17c3-1 4-7 8-7s5 4 10-3' },
  { type: 'donut', label: '구성', icon: 'M12 3a9 9 0 1 0 9 9h-9z' },
  { type: 'checklist', label: '할 일', icon: 'M5 7l2 2 3-4M5 15l2 2 3-4M13 8h6M13 16h6' },
];

/** 컨테이너 크기에 맞춘 비율. 편집기 레이아웃과 독립적으로 원래 크기를 그린 뒤 축소한다. */
export function useFitScale(ref: React.RefObject<HTMLElement | null>, w: number, h: number, pad: number | { x: number; y: number; left?: number }) {
  const px = typeof pad === 'number' ? pad : pad.x;
  const py = typeof pad === 'number' ? pad : pad.y;
  const left = typeof pad === 'number' ? 0 : (pad.left ?? 0);
  const [fit, setFit] = useState(0.4);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const cw = el.clientWidth - px * 2 - left;
      const ch = el.clientHeight - py * 2;
      setFit(Math.max(0.1, Math.min(cw / w, ch / h)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, w, h, px, py, left]);
  return fit;
}

const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2];
const DRAG_THRESHOLD = 5;

type Drag = {
  id: string;
  kind: 'move' | 'resize';
  start: { x: number; y: number };
  cur: { x: number; y: number };
  active: boolean;
};

const spring = { type: 'spring', stiffness: 380, damping: 36 } as const;

function snapSize(frame: GridFrame, wPx: number, hPx: number) {
  const colW = (frame.width - frame.gap * (frame.cols - 1)) / frame.cols;
  const rowH = (frame.height - frame.gap * (frame.baseRows - 1)) / frame.baseRows;
  return {
    w: Math.max(1, Math.min(frame.cols, Math.round((wPx + frame.gap) / (colW + frame.gap)))),
    h: Math.max(1, Math.min(frame.rows, Math.round((hPx + frame.gap) / (rowH + frame.gap)))),
  };
}

function snapCell(frame: GridFrame, xPx: number, yPx: number) {
  const colW = (frame.width - frame.gap * (frame.cols - 1)) / frame.cols;
  const rowH = (frame.height - frame.gap * (frame.baseRows - 1)) / frame.baseRows;
  return { x: Math.round((xPx - frame.x) / (colW + frame.gap)), y: Math.round((yPx - frame.y) / (rowH + frame.gap)) };
}

export function CanvasView() {
  const project = useProjectStore((s) => s.project);
  const zoom = useProjectStore((s) => s.zoom);
  const selectedId = useProjectStore((s) => s.selectedId);
  const selectedIds = useProjectStore((s) => s.selectedIds);
  const preview = useProjectStore((s) => s.preview);
  const placeGhost = useProjectStore((s) => s.placeGhost);
  const { select, setZoom } = useProjectStore.getState();
  // Shift·⌘ 클릭 = 다중 선택 (렌더러의 선택 신호를 이 값으로 가른다)
  const additive = useRef(false);
  const onSelect = (id: string | null) => {
    if (additive.current && id) {
      additive.current = false;
      useProjectStore.getState().toggleSelect(id);
    } else select(id);
  };
  // 적용 전 미리보기: 캔버스에만 반영
  const shown = useMemo(() => {
    if (!preview) return project;
    return {
      ...project,
      widgets: project.widgets.map((w) => {
        if (!preview.ids.includes(w.id)) return w;
        const v = preview.patch.variant && getDefinition(w.type).variants.some((x) => x.id === preview.patch.variant) ? preview.patch.variant : w.variant;
        return { ...w, variant: v, style: { ...w.style, ...preview.patch.style } } as typeof w;
      }),
    };
  }, [project, preview]);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [editTitle, setEditTitle] = useState<string | null>(null);
  const reduce = useReducedMotion();
  const theme = resolveTheme(project.dashboard);
  const view = useMemo(() => resolveView(project, 'edit'), [project]);
  const frame = frameFor(theme, view.canvas, view.layout);
  const { width: W, height: H } = view.output;
  const scrollRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const addOpen = useProjectStore((s) => s.addOpen);
  // 추가 패널이 열리면 캔버스를 패널 오른쪽 공간에 맞춘다(패널이 캔버스를 가리지 않게)
  const panelInset = addOpen ? ADD_PANEL_W + 16 : 0;
  const fit = useFitScale(scrollRef, theme.canvas.width, theme.canvas.height, { x: 28, y: 66, left: panelInset });
  const scale = zoom === 'fit' ? fit : zoom;
  const overflow = view.layout.overflow;
  const names = overflow.map((id) => project.widgets.find((w) => w.id === id)?.title ?? id);
  const grownPx = H - view.canvas.height;

  const tool = useProjectStore((s) => s.tool);
  const [spaceHand, setSpaceHand] = useState(false);
  const hand = tool === 'hand' || spaceHand;
  const [dropHint, setDropHint] = useState(false);

  // Space를 누르고 있는 동안 손 도구
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName));
    const down = (e: KeyboardEvent) => e.code === 'Space' && !typing(e.target) && (e.preventDefault(), setSpaceHand(true));
    const up = (e: KeyboardEvent) => e.code === 'Space' && setSpaceHand(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const startPan = (e: React.PointerEvent) => {
    const el = scrollRef.current;
    if (!el) return;
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    const l = el.scrollLeft;
    const t = el.scrollTop;
    const move = (ev: PointerEvent) => {
      el.scrollLeft = l - (ev.clientX - sx);
      el.scrollTop = t - (ev.clientY - sy);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', () => window.removeEventListener('pointermove', move), { once: true });
  };

  // 갤러리 카드를 캔버스로 끌어다 놓기: 놓은 위치의 위젯 앞 순서로 추가
  const onDrop = (e: React.DragEvent) => {
    setDropHint(false);
    const raw = e.dataTransfer.getData(DRAG_MIME);
    if (!raw) return;
    e.preventDefault();
    const { type, collection, color, explicit } = JSON.parse(raw);
    const target = sheetRef.current ? hitTest(toCanvas(e), '') : undefined;
    const at = target ? project.widgets.findIndex((w) => w.id === target.widgetId) : undefined;
    useProjectStore.getState().addWidget(type, { at: at !== undefined && at >= 0 ? at : undefined, style: explicit ? { design: collection, color } : undefined });
    pushRecent(type);
  };

  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;

  const toCanvas = (e: { clientX: number; clientY: number }) => {
    const r = sheetRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };

  const rectOf = (it: LayoutItem) => cellRect(frame, it);
  const ctxOf = () => ({ widgets: project.widgets, layout: project.layout, mode: project.layoutMode, area: editArea(project) });
  const itemOf = (id: string) => view.layout.items.find((i) => i.widgetId === id);

  const hitTest = (p: { x: number; y: number }, exclude: string) =>
    view.layout.items.find((it) => {
      if (it.widgetId === exclude) return false;
      const r = rectOf(it);
      return p.x >= r.left && p.x <= r.left + r.width && p.y >= r.top && p.y <= r.top + r.height;
    });

  // ── 드래그로 놓을 때의 규칙 ──
  //  위젯 가운데 → 자리 교환(크기가 안 맞으면 그 위젯 옆으로 끼워 넣기)
  //  위젯 가장자리 → 그 위젯 앞(왼쪽·위) 또는 뒤(오른쪽·아래)에 끼워 넣기
  //  캔버스 가장자리 빈 곳 → 맨 위·아래·왼쪽·오른쪽으로
  // 결과는 놓기 전에 미리 보여 주고, 같은 자리 판단은 한 번만 계산한다
  type Plan = { kind: 'swap'; target: string; layout: LayoutResult } | { kind: 'move'; intent: Intent; label: string; layout: LayoutResult; at: LayoutItem } | { kind: 'none'; target: string | null };
  const planCache = useRef<{ layout: unknown; map: Map<string, Plan> }>({ layout: null, map: new Map() });
  const planDrop = (id: string, p: { x: number; y: number }): Plan => {
    if (planCache.current.layout !== project) planCache.current = { layout: project, map: new Map() };
    const target = hitTest(p, id);
    let intent: Intent | null = null;
    let label = '';
    let tryKey = '';
    if (target) {
      const r = rectOf(target);
      const fx = (p.x - r.left) / r.width;
      const fy = (p.y - r.top) / r.height;
      const center = fx > 0.25 && fx < 0.75 && fy > 0.25 && fy < 0.75;
      if (center) {
        tryKey = `swap:${target.widgetId}`;
        const hit = planCache.current.map.get(tryKey);
        if (hit) return hit;
        const sw = swapLocal(ctxOf(), id, target.widgetId);
        if (sw) {
          const plan: Plan = { kind: 'swap', target: target.widgetId, layout: sw };
          planCache.current.map.set(tryKey, plan);
          return plan;
        }
        // 고정된 위젯 위(가운데)에는 놓지 않는다 — 가장자리에 놓으면 그 옆에 끼워 넣는다
        if (project.widgets.find((w) => w.id === target.widgetId)?.placement?.pin) return { kind: 'none', target: target.widgetId };
        intent = { kind: 'near', target: target.widgetId };
        label = '옆에 넣기';
      } else {
        const before = Math.min(fx, fy) < Math.min(1 - fx, 1 - fy);
        intent = { kind: before ? 'before' : 'after', target: target.widgetId };
        label = before ? '앞에 넣기' : '뒤에 넣기';
      }
    } else {
      const ex = frame.width * 0.12;
      const ey = frame.height * 0.12;
      // 캔버스 안쪽(가장자리 띠)에서만 — 캔버스 밖에 놓으면 원래 자리로 돌아간다
      const pad = 24;
      const inside = p.x >= frame.x - pad && p.x <= frame.x + frame.width + pad && p.y >= frame.y - pad && p.y <= frame.y + frame.height + pad;
      const edge = !inside ? null : p.y < frame.y + ey ? 'top' : p.y > frame.y + frame.height - ey ? 'bottom' : p.x < frame.x + ex ? 'left' : p.x > frame.x + frame.width - ex ? 'right' : null;
      if (edge) {
        intent = { kind: edge };
        label = { top: '맨 위로', bottom: '맨 아래로', left: '왼쪽 끝으로', right: '오른쪽 끝으로' }[edge];
      }
    }
    if (!intent) return { kind: 'none', target: target?.widgetId ?? null };
    const key = `${intent.kind}:${'target' in intent ? intent.target : ''}`;
    const hit = planCache.current.map.get(key);
    if (hit) return hit;
    const r = moveWithIntent(ctxOf(), id, intent);
    const at = r?.layout.items.find((i) => i.widgetId === id);
    const plan: Plan = r && at ? { kind: 'move', intent, label, layout: r.layout, at } : { kind: 'none', target: target?.widgetId ?? null };
    planCache.current.map.set(key, plan);
    return plan;
  };

  // 드래그 시작: 위젯 본문(이동) 또는 오른쪽 아래 핸들(크기)
  const beginDrag = (e: React.PointerEvent, id: string, kind: Drag['kind']) => {
    if (e.button !== 0) return;
    const p = toCanvas(e);
    setDrag({ id, kind, start: p, cur: p, active: kind === 'resize' });
  };

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const p = toCanvas(e);
      const active = d.active || Math.hypot(p.x - d.start.x, p.y - d.start.y) * scale > DRAG_THRESHOLD;
      setDrag({ ...d, cur: p, active });
    };
    const up = () => {
      const d = dragRef.current;
      setDrag(null);
      if (!d || !d.active) return;
      const st = useProjectStore.getState();
      const it = itemOf(d.id);
      const w = project.widgets.find((x) => x.id === d.id);
      if (!it || !w) return;
      const r = rectOf(it);
      const dx = d.cur.x - d.start.x;
      const dy = d.cur.y - d.start.y;
      const pin = w.placement?.pin;
      if (d.kind === 'resize') {
        const s = snapSize(frame, r.width + dx, r.height + dy);
        if (pin) st.setPlacement(d.id, { pin: { ...pin, w: Math.min(s.w, pin.cols - pin.x), h: Math.min(s.h, pin.rows - pin.y) }, span: { w: s.w, h: s.h } });
        else st.setPlacement(d.id, { span: s });
        return;
      }
      if (pin) {
        // 고정된 위젯은 놓은 칸으로 옮긴다
        const c = snapCell(frame, r.left + dx, r.top + dy);
        st.setPlacement(d.id, { pin: { ...pin, x: Math.max(0, Math.min(pin.cols - pin.w, c.x)), y: Math.max(0, Math.min(pin.rows - pin.h, c.y)) } });
        return;
      }
      // 교환·끼워 넣기·가장자리로 옮기기 중 하나를 하나의 작업으로 기록, 놓을 수 없으면 원래 칸으로 스프링 복귀
      const plan = planDrop(d.id, d.cur);
      if (plan.kind === 'swap') st.swapWidgets(d.id, plan.target);
      else if (plan.kind === 'move') st.moveWidgetTo(d.id, plan.intent);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    window.addEventListener('pointercancel', up, { once: true });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    // drag 시작 시에만 리스너를 붙인다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.id, drag?.kind]);

  const stepZoom = (dir: 1 | -1) => {
    const cur = scale;
    const next = dir > 0 ? ZOOM_STEPS.find((z) => z > cur + 0.001) : [...ZOOM_STEPS].reverse().find((z) => z < cur - 0.001);
    if (next) setZoom(next);
  };

  // ── 드래그 미리보기 ──
  let ghost: { left: number; top: number; width: number; height: number } | null = null;
  let dropTarget: string | null = null;
  let dropValid = false;
  let dropBox: { rect: { left: number; top: number; width: number; height: number }; label: string } | null = null;
  let lift: { id: string; dx: number; dy: number } | null = null;
  let renderView = view;
  if (drag?.active) {
    const it = itemOf(drag.id);
    if (it) {
      const r = rectOf(it);
      const dx = drag.cur.x - drag.start.x;
      const dy = drag.cur.y - drag.start.y;
      if (drag.kind === 'resize') {
        const s = snapSize(frame, r.width + dx, r.height + dy);
        ghost = { left: r.left, top: r.top, ...(({ width, height }) => ({ width, height }))(cellRect(frame, { x: it.x, y: it.y, w: s.w, h: s.h })) };
      } else {
        const pinned = project.widgets.find((w) => w.id === drag.id)?.placement?.pin;
        if (pinned) {
          ghost = { left: r.left + dx, top: r.top + dy, width: r.width, height: r.height };
        } else {
          // 위젯을 들어 올려 포인터를 따라가게 하고, 놓일 자리의 교환 결과를 미리 보여준다
          lift = { id: drag.id, dx, dy };
          const plan = planDrop(drag.id, drag.cur);
          if (plan.kind === 'swap') {
            dropTarget = plan.target;
            dropValid = true;
            renderView = { ...view, layout: { ...plan.layout, items: plan.layout.items.map((i) => (i.widgetId === drag.id ? { ...it } : i)) } };
          } else if (plan.kind === 'move') {
            // 주변 위젯이 비켜 선 모습을 미리 보이고, 들고 있는 위젯이 들어갈 자리를 표시
            renderView = { ...view, layout: { ...plan.layout, items: plan.layout.items.map((i) => (i.widgetId === drag.id ? { ...it } : i)) } };
            dropBox = { rect: rectOf(plan.at), label: plan.label };
          } else if (plan.target) {
            dropTarget = plan.target;
            dropValid = false;
          }
        }
      }
    }
  }

  const selItem = selectedId ? itemOf(selectedId) : undefined;
  const selWidget = project.widgets.find((w) => w.id === selectedId);
  const inv = 1 / Math.max(scale, 0.2);

  return (
    <main className="ds-stage" aria-label="대시보드 캔버스">
      <Onboarding />
      {overflow.length ? (
        <div className="ds-banner warn" role="alert" data-testid="overflow-banner">
          <b>공간 부족</b>
          <span className="grow">
            {names.join(', ')} — {overflow.length}개 위젯을 넣을 자리가 없어 표시하지 않았습니다. 고정을 풀거나 위젯을 삭제하세요. 이 상태에서는 PNG를 내보내지 않습니다.
          </span>
        </div>
      ) : grownPx > 0 ? (
        <div className="ds-banner info" role="status" data-testid="grow-banner">
          <b>캔버스 확장</b>
          <span className="grow">
            위젯을 읽을 수 있는 크기로 유지하려고 캔버스를 아래로 {grownPx}px 늘렸습니다. 지금 PNG는 {W}×{H}입니다. 16:9 한 장이 필요하면 캡처 모드에서 비율을 고르세요.
          </span>
        </div>
      ) : view.layout.usedFallback ? (
        <div className="ds-banner info" role="status" data-testid="fallback-banner">
          <b>압축 밀도</b>
          <span className="grow">{LAYOUT_LABEL[project.layoutMode]} 배치에서 일부 위젯을 최소 크기로 줄여 정보 밀도를 높였습니다.</span>
        </div>
      ) : null}
      <div
        className={`ds-scroll${hand ? ' hand' : ''}${dropHint ? ' drop' : ''}`}
        ref={scrollRef}
        onPointerDownCapture={(e) => {
          if (hand) {
            e.stopPropagation();
            startPan(e);
          }
        }}
        onPointerDown={(e) => e.target === e.currentTarget && select(null)}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(DRAG_MIME)) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            if (!dropHint) setDropHint(true);
          }
        }}
        onDragLeave={(e) => e.target === e.currentTarget && setDropHint(false)}
        onDrop={onDrop}
        data-testid="canvas-scroll"
      >
        <div className="ds-scroll-inner" style={panelInset ? { paddingLeft: 28 + panelInset } : undefined} onPointerDown={(e) => e.target === e.currentTarget && select(null)}>
          <div className="ds-sheet" ref={sheetRef} style={{ width: W * scale, height: H * scale }} data-testid="canvas-sheet" data-output={`${W}x${H}`}>
            <div
              className="ds-sheet-scale"
              style={{ width: W, height: H, transform: `scale(${scale})` }}
              onPointerDownCapture={(e) => {
                const el = (e.target as HTMLElement).closest<HTMLElement>('[data-widget-id]');
                if (!el || (e.target as HTMLElement).closest('[data-editor-only]')) return;
                if (e.shiftKey || e.metaKey || e.ctrlKey) {
                  additive.current = true;
                  return;
                }
                beginDrag(e, el.dataset.widgetId!, 'move');
              }}
              onContextMenu={(e) => {
                const el = (e.target as HTMLElement).closest<HTMLElement>('[data-widget-id]');
                if (!el || (e.target as HTMLElement).closest('[data-editor-only]')) return;
                e.preventDefault();
                const id = el.dataset.widgetId!;
                if (!useProjectStore.getState().selectedIds.includes(id)) select(id);
                setMenu({ id, x: e.clientX, y: e.clientY });
              }}
              onDoubleClick={(e) => {
                const el = (e.target as HTMLElement).closest<HTMLElement>('[data-widget-id]');
                if (!el || (e.target as HTMLElement).closest('[data-editor-only]')) return;
                const id = el.dataset.widgetId!;
                const r = el.getBoundingClientRect();
                // 위쪽 제목 줄을 두 번 누르면 제목, 그 밖은 데이터 편집
                if ((e.clientY - r.top) / scale < 70) setEditTitle(id);
                else {
                  select(id);
                  if (!useProjectStore.getState().inspectorOpen) useProjectStore.getState().toggleInspector();
                  setTimeout(() => window.dispatchEvent(new Event('ds:focus-data')), 60);
                }
              }}
            >
              <DashboardRenderer project={shown} view={renderView} mode="edit" onSelect={onSelect} lift={lift} />
              {project.widgets.length === 0 ? (
                <div className="ds-empty-canvas" data-editor-only="" data-testid="empty-canvas" style={{ transform: `translate(-50%, -50%) scale(${Math.min(inv, 2.6)})` }}>
                  <b>첫 위젯을 골라 보세요</b>
                  <span>몇 개를 넣든 빈 곳 없이 자동으로 배치됩니다. 나중에 끌어서 바꾸거나 크기를 고정할 수 있습니다.</span>
                  <div className="quick" role="group" aria-label="빠른 추가">
                    {QUICK.map((q) => (
                      <button key={q.type} onClick={() => useProjectStore.getState().addWidget(q.type, { variant: q.variant })} data-testid={`quick-add-${q.type}`}>
                        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                          <path d={q.icon} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        {q.label}
                      </button>
                    ))}
                  </div>
                  <div className="alt">
                    <button onClick={() => useProjectStore.getState().openDataStudio()} data-testid="empty-data">
                      엑셀·CSV로 그래프 만들기
                    </button>
                    <a href="/templates">업무별 템플릿에서 시작</a>
                  </div>
                </div>
              ) : null}
              <div className="ds-overlay" data-editor-only="">
                {dropTarget
                  ? (() => {
                      // 놓일 자리 미리보기: 파랑 = 교환 가능 / 빨강 = 놓을 수 없음(원래 자리로 돌아감)
                      const r = rectOf(itemOf(dropTarget)!);
                      return (
                        <div className={`ds-drop${dropValid ? '' : ' invalid'}`} data-testid="drop-target" data-valid={dropValid} style={{ left: r.left - 6, top: r.top - 6, width: r.width + 12, height: r.height + 12 }}>
                          <span style={{ transform: `scale(${Math.min(inv, 2.6)})` }}>{dropValid ? '자리 바꾸기' : '놓을 수 없음'}</span>
                        </div>
                      );
                    })()
                  : null}
                {dropBox ? (
                  <div className="ds-drop insert" data-testid="drop-insert" data-label={dropBox.label} style={{ left: dropBox.rect.left - 6, top: dropBox.rect.top - 6, width: dropBox.rect.width + 12, height: dropBox.rect.height + 12 }}>
                    <span style={{ transform: `scale(${Math.min(inv, 2.6)})` }}>{dropBox.label}</span>
                  </div>
                ) : null}
                {ghost ? <div className={`ds-ghost ${drag?.kind}`} data-testid="drag-ghost" style={ghost} /> : null}
                {!drag ? <PlaceZones frame={frame} items={view.layout.items} rectOf={rectOf} inv={inv} /> : null}
                {placeGhost && placeGhost.layout.grid.cols === view.layout.grid.cols && !drag
                  ? placeGhost.layout.items.map((it) => {
                      // 추가 전 미리보기: 새 위젯 자리(채움) + 자리가 바뀌는 기존 위젯(점선)
                      const cur = itemOf(it.widgetId);
                      const isNew = it.widgetId === placeGhost.newId;
                      if (!isNew && cur && cur.x === it.x && cur.y === it.y && cur.w === it.w && cur.h === it.h) return null;
                      const r = rectOf(it);
                      return (
                        <div key={it.widgetId} className={`ds-place${isNew ? ' new' : ''}`} data-testid={isNew ? 'place-ghost' : 'place-moved'} style={{ left: r.left, top: r.top, width: r.width, height: r.height, borderWidth: 2 * inv }}>
                          {isNew ? <span style={{ transform: `scale(${Math.min(inv, 2.6)})` }}>여기에 추가</span> : null}
                        </div>
                      );
                    })
                  : null}
                {view.layout.items
                  .filter((it) => project.widgets.find((w) => w.id === it.widgetId)?.placement?.pin)
                  .map((it) => {
                    const r = rectOf(it);
                    return (
                      <div key={it.widgetId} className="ds-pin-mark" style={{ left: r.left + r.width - 34, top: r.top + 10, transform: `scale(${Math.min(inv, 2.4)})` }} title="고정됨">
                        <PinIcon size={13} />
                      </div>
                    );
                  })}
                {selectedIds
                  .filter((id) => id !== selectedId)
                  .map((id) => {
                    const it = itemOf(id);
                    if (!it) return null;
                    const r = rectOf(it);
                    return <div key={id} className="ds-multi" data-testid="multi-outline" style={{ left: r.left - 5, top: r.top - 5, width: r.width + 10, height: r.height + 10, borderWidth: 2 * inv }} />;
                  })}
                {editTitle && itemOf(editTitle) ? (
                  <TitleEditor
                    key={editTitle}
                    rect={rectOf(itemOf(editTitle)!)}
                    inv={inv}
                    value={project.widgets.find((w) => w.id === editTitle)?.title ?? ''}
                    onDone={(v) => {
                      if (v !== null) useProjectStore.getState().updateWidget(editTitle, { title: v });
                      setEditTitle(null);
                    }}
                  />
                ) : null}
                {selItem && selWidget && !drag?.active && !editTitle ? (
                  <SelectionFrame
                    rect={rectOf(selItem)}
                    inv={inv}
                    reduce={!!reduce}
                    label={getDefinition(selWidget.type).label}
                    widgetId={selWidget.id}
                    size={selWidget.placement?.size ?? 'auto'}
                    pinned={!!selWidget.placement?.pin}
                    sizeLocked={!!selWidget.placement?.lockSize}
                    manual={!!selWidget.placement?.span}
                    onResizeStart={(e) => (e.stopPropagation(), beginDrag(e, selWidget.id, 'resize'))}
                    type={selWidget.type}
                    canvasW={W}
                    scale={scale}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
      {menu ? <ContextMenu at={menu} onClose={() => setMenu(null)} onRename={(id) => setEditTitle(id)} /> : null}
      <HistoryCapsule />
      <AddPanel />
      <FloatingDock scale={scale} onZoom={stepZoom} onFit={() => setZoom('fit')} />
      <div className="ds-narrow-note">좁은 화면에서는 미리보기와 캡처만 지원합니다</div>
    </main>
  );
}

function PinIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" aria-hidden>
      <path d="M6.5 2.8h5l-.8 4.3 2.8 3H4.5l2.8-3-.8-4.3zM9 10.1v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 선택 테두리 + 맥락 도구막대(위젯을 선택했을 때만). 결과물(PNG)에는 들어가지 않는다.
 * 도구막대는 위젯 위 → 아래 → 위젯 안쪽 위 순서로 공간이 있는 곳에 놓고, 캔버스 좌우 밖으로 나가지 않게 한다.
 */
function SelectionFrame({
  rect: r,
  inv,
  reduce,
  label,
  widgetId,
  size,
  pinned,
  sizeLocked,
  manual,
  onResizeStart,
  type,
  canvasW,
  scale,
}: {
  rect: { left: number; top: number; width: number; height: number };
  inv: number;
  reduce: boolean;
  label: string;
  widgetId: string;
  size: string;
  pinned: boolean;
  sizeLocked: boolean;
  manual: boolean;
  onResizeStart: (e: React.PointerEvent) => void;
  type: string;
  canvasW: number;
  scale: number;
}) {
  const st = useProjectStore.getState();
  const [designOpen, setDesignOpen] = useState(false);
  useEffect(() => {
    const on = (e: Event) => (e as CustomEvent).detail === widgetId && setDesignOpen(true);
    window.addEventListener('ds:open-design-pop', on);
    return () => window.removeEventListener('ds:open-design-pop', on);
  }, [widgetId]);
  const pad = 6;
  const barH = 52 * inv; // 화면 기준 높이
  // 실제 도구막대 폭을 재서 캔버스 가장자리 밖으로 나가지 않게 보정
  const barRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(560);
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMeasured(el.offsetWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const barW = Math.min(measured * inv, canvasW - 16 * inv);
  const place = r.top > barH + 24 * inv ? 'above' : r.top + r.height + barH + 24 * inv < 99999 && r.height < 1080 - r.top - barH - 30 * inv ? 'below' : 'inside';
  const cx = Math.min(Math.max(r.left + r.width / 2, barW / 2 + 8 * inv), canvasW - barW / 2 - 8 * inv);
  const top = place === 'above' ? r.top - 14 * inv : place === 'below' ? r.top + r.height + 14 * inv : r.top + 12 * inv;
  void scale;
  const btn = (key: string, title: string, onClick: () => void, children: React.ReactNode, on?: boolean) => (
    <motion.button key={key} whileTap={{ scale: 0.9 }} className={on ? 'on' : undefined} aria-pressed={on} title={title} aria-label={title} onClick={onClick} data-testid={`ctx-${key}`}>
      {children}
    </motion.button>
  );
  return (
    <>
      <motion.div
        className="ds-sel"
        data-testid="selection"
        initial={false}
        animate={{ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 }}
        transition={reduce ? { duration: 0 } : spring}
      >
        <div
          className="ds-resize"
          role="slider"
          aria-label="크기 조절"
          title="드래그해서 크기 조절"
          data-testid="resize-handle"
          style={{ transform: `scale(${Math.min(inv, 3)})` }}
          onPointerDown={onResizeStart}
        />
      </motion.div>
      <motion.div
        key={widgetId}
        ref={barRef}
        className="ds-ctx"
        data-testid="context-toolbar"
        data-place={place}
        initial={reduce ? false : { opacity: 0, left: cx, top, scale: 0.85 * inv }}
        animate={{ opacity: 1, left: cx, top, scale: inv }}
        exit={{ opacity: 0 }}
        transition={reduce ? { duration: 0 } : spring}
        style={{ x: '-50%', y: place === 'above' ? '-100%' : '0%', transformOrigin: place === 'above' ? '50% 100%' : '50% 0' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="name" data-testid="selection-label">
          {label}
        </span>
        <span className="sep" />
        <div className="seg" role="radiogroup" aria-label="위젯 크기">
          {SIZE_CLASS_ORDER.map((s) => (
            <motion.button
              key={s}
              whileTap={{ scale: 0.9 }}
              role="radio"
              aria-checked={size === s && !manual}
              className={size === s && !manual ? 'on' : undefined}
              onClick={() => st.setPlacement(widgetId, { size: s, span: null })}
              title={s === 'auto' ? '자동 크기' : `${SIZE_CLASS[s].label} 크기`}
              data-testid={`ctx-size-${s}`}
            >
              {SIZE_CLASS[s].label}
            </motion.button>
          ))}
          {manual ? <span className="manual">직접 조절</span> : null}
        </div>
        <span className="sep" />
        <div className="tools" role="group" aria-label="위젯 도구">
        {btn('pin', pinned ? '위치 고정 해제' : '위치 고정', () => st.togglePin(widgetId), <PinIcon />, pinned)}
        {btn('lock-size', sizeLocked ? '크기 고정 해제' : '크기 고정 (자동 배치에서도 크기 유지)', () => st.setPlacement(widgetId, { lockSize: !sizeLocked }), <CtxIcon d="M3.5 6.5v-3h3M11.5 3.5h3v3M14.5 11.5v3h-3M6.5 14.5h-3v-3M7 9h4" />, sizeLocked)}
        {btn('duplicate', '복제 (⌘D)', () => st.duplicateWidget(widgetId), <CtxIcon d="M6.5 6.5h7v7h-7zM4.5 11.5h-1v-8h8v1" />)}
        {btn('design', '그래프 디자인·재질', () => setDesignOpen((v) => !v), <CtxIcon d="M9 3.5a5.5 5.5 0 100 11c.9 0 1.3-.6 1.3-1.2 0-.8-.7-1-.7-1.8 0-.6.5-1 1.1-1h1.6a2.2 2.2 0 002.2-2.2c0-2.7-2.5-4.8-5.5-4.8z" />, designOpen)}
        {btn(
          'data',
          '데이터 수정',
          () => {
            if (!useProjectStore.getState().inspectorOpen) st.toggleInspector();
            setTimeout(() => window.dispatchEvent(new Event('ds:focus-data')), 60);
          },
          <CtxIcon d="M3.5 4.5h11M3.5 9h11M3.5 13.5h7M12.5 12l2 2" />,
        )}
        </div>
        <span className="sep" />
        <motion.button whileTap={{ scale: 0.9 }} className="danger" title="삭제 (Delete)" aria-label="삭제 (Delete)" onClick={() => st.removeWidget(widgetId)} data-testid="ctx-delete">
          <CtxIcon d="M3.5 5h11M7.2 5V3.6h3.6V5M5 5l.7 9.4h6.6L13 5M7.6 7.6v4.4M10.4 7.6v4.4" />
        </motion.button>
        {designOpen ? <DesignPopover widgetId={widgetId} anchor={barRef.current} onClose={() => setDesignOpen(false)} /> : null}
      </motion.div>
    </>
  );
}

function CtxIcon({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}
