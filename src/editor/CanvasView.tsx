'use client';
import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useProjectStore } from '@/project-store/store';
import { DashboardRenderer, gridFrame } from '@/dashboard-renderer/DashboardRenderer';
import { cellRect } from '@/layout-engine';
import { getTheme } from '@/theme-engine';
import { getDefinition } from '@/widgets/registry';
import { IconMinus, IconPlus, IconTrash } from './icons';
import { LAYOUT_LABEL } from './Toolbar';

/** 컨테이너 크기에 맞춘 비율. 편집기 레이아웃과 독립적으로 1920×1080을 그린 뒤 축소한다. */
export function useFitScale(ref: React.RefObject<HTMLElement | null>, w: number, h: number, pad: number) {
  const [fit, setFit] = useState(0.4);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const cw = el.clientWidth - pad * 2;
      const ch = el.clientHeight - pad * 2;
      setFit(Math.max(0.1, Math.min(cw / w, ch / h)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, w, h, pad]);
  return fit;
}

const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2];

function SelectionOverlay({ scale }: { scale: number }) {
  const project = useProjectStore((s) => s.project);
  const selectedId = useProjectStore((s) => s.selectedId);
  const reduce = useReducedMotion();
  const theme = getTheme(project.dashboard.themeId);
  const item = project.layout.items.find((i) => i.widgetId === selectedId);
  const widget = project.widgets.find((w) => w.id === selectedId);
  if (!item || !widget) return null;
  const r = cellRect(gridFrame(theme), item);
  const pad = 6;
  // 화면에서 항상 같은 크기로 보이도록 확대율의 역수로 키운다. 테두리 위에 걸쳐 놓아 내용을 덜 가린다.
  const tagScale = 1 / Math.max(scale, 0.2);
  return (
    <div className="ds-overlay" data-editor-only="">
      <motion.div
        className="ds-sel"
        data-testid="selection"
        initial={false}
        animate={{ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 36 }}
      >
        <div className="ds-sel-tag" style={{ transform: `translateY(-50%) scale(${tagScale})` }}>
          {getDefinition(widget.type).label}
          <button aria-label="위젯 삭제" title="삭제 (Delete)" onClick={() => useProjectStore.getState().removeWidget(widget.id)} data-testid="overlay-delete">
            <IconTrash width={11} height={11} />
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function CanvasView() {
  const project = useProjectStore((s) => s.project);
  const zoom = useProjectStore((s) => s.zoom);
  const { select, setZoom } = useProjectStore.getState();
  const theme = getTheme(project.dashboard.themeId);
  const { width: W, height: H } = theme.canvas;
  const scrollRef = useRef<HTMLDivElement>(null);
  const fit = useFitScale(scrollRef, W, H, 40);
  const scale = zoom === 'fit' ? fit : zoom;
  const overflow = project.layout.overflow;
  const names = overflow.map((id) => project.widgets.find((w) => w.id === id)?.title ?? id);

  const stepZoom = (dir: 1 | -1) => {
    const cur = scale;
    const next = dir > 0 ? ZOOM_STEPS.find((z) => z > cur + 0.001) : [...ZOOM_STEPS].reverse().find((z) => z < cur - 0.001);
    if (next) setZoom(next);
  };

  return (
    <main className="ds-stage" aria-label="대시보드 캔버스">
      {overflow.length ? (
        <div className="ds-banner warn" role="alert" data-testid="overflow-banner">
          <b>공간 부족</b>
          <span className="grow">
            {names.join(', ')} — {overflow.length}개 위젯이 1920×1080 출력 영역에 들어가지 않아 캔버스에 표시하지 않았습니다. 위젯을 삭제하거나 중요도를 낮추거나 밀집 배치를 사용하세요. 이 상태에서는 PNG를 내보내지 않습니다.
          </span>
        </div>
      ) : project.layout.usedFallback ? (
        <div className="ds-banner info" role="status" data-testid="fallback-banner">
          <b>대체 배치</b>
          <span className="grow">{LAYOUT_LABEL[project.layoutMode]} 배치로는 모든 위젯이 들어가지 않아 밀집 배치 규칙으로 배치했습니다.</span>
        </div>
      ) : null}
      <div className="ds-scroll" ref={scrollRef} onPointerDown={(e) => e.target === e.currentTarget && select(null)}>
        <div className="ds-scroll-inner" onPointerDown={(e) => e.target === e.currentTarget && select(null)}>
          <div className="ds-sheet" style={{ width: W * scale, height: H * scale }} data-testid="canvas-sheet">
            <div className="ds-sheet-scale" style={{ width: W, height: H, transform: `scale(${scale})` }}>
              <DashboardRenderer project={project} mode="edit" onSelect={select} />
              <SelectionOverlay scale={scale} />
            </div>
          </div>
        </div>
      </div>
      <div className="ds-zoom" role="group" aria-label="확대 및 축소">
        <button className="ds-icon" onClick={() => stepZoom(-1)} aria-label="축소" data-testid="zoom-out">
          <IconMinus />
        </button>
        <button className="pct" onClick={() => setZoom('fit')} title="화면에 맞추기" data-testid="zoom-fit">
          {Math.round(scale * 100)}%
        </button>
        <button className="ds-icon" onClick={() => stepZoom(1)} aria-label="확대" data-testid="zoom-in">
          <IconPlus />
        </button>
      </div>
      <div className="ds-narrow-note">좁은 화면에서는 미리보기와 캡처만 지원합니다</div>
    </main>
  );
}
