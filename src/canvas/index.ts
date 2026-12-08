// 캔버스 규격 — 편집 캔버스와 Capture 출력 비율, 그리고 위젯이 놓이는 영역 계산.
// React에 의존하지 않는 순수 모듈 (store·renderer·export·테스트가 함께 쓴다)
import type { CaptureRatioId, CaptureSettings, LayoutResult } from '@/shared-types';
import type { DashboardTheme } from '@/theme-engine';
import type { GridFrame, LayoutArea, LayoutOptions } from '@/layout-engine';
import type { Project } from '@/shared-types';
import { computeLayout } from '@/layout-engine';
import { resolveTheme } from '@/theme-engine';

export interface CanvasSize {
  width: number;
  height: number;
}

export const CAPTURE_RATIOS: { id: CaptureRatioId; label: string; size: CanvasSize }[] = [
  { id: 'canvas', label: '편집 화면 그대로', size: { width: 0, height: 0 } },
  { id: '16:9', label: '16:9', size: { width: 1920, height: 1080 } },
  { id: '4:3', label: '4:3', size: { width: 1920, height: 1440 } },
  { id: '1:1', label: '1:1', size: { width: 1600, height: 1600 } },
  { id: '4:5', label: '4:5', size: { width: 1440, height: 1800 } },
  { id: 'a4-landscape', label: 'A4 가로', size: { width: 2339, height: 1654 } },
  { id: 'a4-portrait', label: 'A4 세로', size: { width: 1654, height: 2339 } },
  { id: 'custom', label: '사용자 지정', size: { width: 1920, height: 1080 } },
];

export const CUSTOM_LIMITS = { min: 800, max: 4000 };

export const DEFAULT_CAPTURE: CaptureSettings = { ratio: 'canvas', custom: { width: 1920, height: 1080 } };

export function captureCanvas(s: CaptureSettings, edit: CanvasSize = { width: 1920, height: 1080 }): CanvasSize {
  if (s.ratio === 'canvas') return edit;
  if (s.ratio === 'custom') {
    const clamp = (n: number) => Math.round(Math.min(CUSTOM_LIMITS.max, Math.max(CUSTOM_LIMITS.min, n || 0)));
    return { width: clamp(s.custom.width), height: clamp(s.custom.height) };
  }
  return CAPTURE_RATIOS.find((r) => r.id === s.ratio)!.size;
}

/** 위젯이 놓이는 영역(헤더·여백 제외) */
export function contentArea(theme: DashboardTheme, canvas: CanvasSize): LayoutArea & { x: number; y: number } {
  const s = theme.space;
  const y = s.padTop + s.header + s.headerGap;
  return { x: s.padX, y, width: canvas.width - s.padX * 2, height: canvas.height - y - s.padBottom, gap: s.gap };
}

export function frameFor(theme: DashboardTheme, canvas: CanvasSize, layout: LayoutResult): GridFrame {
  const a = contentArea(theme, canvas);
  return { x: a.x, y: a.y, width: a.width, height: a.height, gap: a.gap, cols: layout.grid.cols, rows: layout.grid.rows, baseRows: layout.grid.baseRows };
}

// ── 화면(뷰) 결정 ───────────────────────────────────────────

export interface RenderView {
  /** 기본 캔버스 크기(확장 전) */
  canvas: CanvasSize;
  layout: LayoutResult;
  /** 실제 출력 크기(아래로 확장된 높이 포함) */
  output: CanvasSize;
}

/** 편집 캔버스의 위젯 영역 */
export function editArea(project: Pick<Project, 'dashboard'>) {
  const theme = resolveTheme(project.dashboard);
  return contentArea(theme, theme.canvas);
}

/** 고정되지 않은 위젯 전체를 다시 배치한다. 캔버스는 늘리지 않는다 */
export function editLayout(project: Pick<Project, 'widgets' | 'layoutMode' | 'dashboard'>, opts: LayoutOptions = {}): LayoutResult {
  return computeLayout(project.widgets, project.layoutMode, editArea(project), { ...opts, allowGrow: false });
}

function outputSize(theme: DashboardTheme, canvas: CanvasSize, layout: LayoutResult): CanvasSize {
  const a = contentArea(theme, canvas);
  const rowH = (a.height - a.gap * (layout.grid.baseRows - 1)) / layout.grid.baseRows;
  const extra = Math.max(0, layout.grid.rows - layout.grid.baseRows) * (rowH + a.gap);
  return { width: canvas.width, height: Math.round(canvas.height + extra) };
}

/**
 * edit: 편집 캔버스(16:9) + 사용자가 만든 배치 그대로.
 * capture: 선택한 출력 비율. 편집 캔버스와 같은 크기면 편집 배치를 그대로 쓰고(고정·수동 크기 보존),
 * 다르면 그 비율에 맞춰 새로 자동 배치한다. 편집 배치는 바뀌지 않는다. 고정 비율이므로 캔버스를 늘리지 않는다.
 */
export function resolveView(project: Project, target: 'edit' | 'capture'): RenderView {
  const theme = resolveTheme(project.dashboard);
  if (target === 'edit') return { canvas: theme.canvas, layout: project.layout, output: outputSize(theme, theme.canvas, project.layout) };
  const canvas = captureCanvas(project.capture, theme.canvas);
  const grown = project.layout.grid.rows > project.layout.grid.baseRows;
  // 편집 화면과 같은 크기면 사용자가 만든 배치를 그대로 쓴다 (위치·크기를 바꾸지 않는다)
  if (canvas.width === theme.canvas.width && canvas.height === theme.canvas.height && !grown) {
    return { canvas, layout: project.layout, output: outputSize(theme, canvas, project.layout) };
  }
  const layout = computeLayout(project.widgets, project.layoutMode, contentArea(theme, canvas), { allowGrow: false });
  return { canvas, layout, output: outputSize(theme, canvas, layout) };
}
