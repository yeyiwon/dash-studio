// 캔버스 규격 — 편집 캔버스와 Capture 출력 비율, 그리고 위젯이 놓이는 영역 계산.
// React에 의존하지 않는 순수 모듈 (store·renderer·export·테스트가 함께 쓴다)
import type { CaptureRatioId, CaptureSettings, LayoutResult } from '@/shared-types';
import type { DashboardTheme } from '@/theme-engine';
import type { GridFrame, LayoutArea, LayoutOptions } from '@/layout-engine';
import type { Project } from '@/shared-types';
import { computeLayout } from '@/layout-engine';
import { presetLayout } from '@/layout-engine/presets';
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
  const layout = outputLayout(project, project.widgets, contentArea(theme, canvas));
  return { canvas, layout, output: outputSize(theme, canvas, layout) };
}

/** 출력 비율용 배치: 레이아웃 틀을 쓰는 프로젝트면 같은 틀로, 아니면 자동 배치. 편집 배치는 건드리지 않는다 */
function outputLayout(project: Project, widgets: Project['widgets'], area: LayoutArea): LayoutResult {
  if (project.layoutPreset && !widgets.some((w) => w.placement?.pin)) {
    const r = presetLayout(widgets, project.layoutPreset, area, project.layoutMode);
    if (r.layout) return r.layout;
  }
  return computeLayout(widgets, project.layoutMode, area, { allowGrow: false });
}

export const MAX_PAGES = 8;

/**
 * 출력 쪽 목록. 한 쪽에 모두 들어가면 1쪽.
 * 들어가지 않고 사용자가 '쪽 나누기'를 승인했으면 순서대로 채워 여러 쪽으로 나눈다 (위젯을 줄이거나 자르지 않는다).
 */
export function resolvePages(project: Project): { views: RenderView[]; overflow: string[]; splitPossible: number } {
  const base = resolveView(project, 'capture');
  if (!base.layout.overflow.length) return { views: [base], overflow: [], splitPossible: 0 };
  const theme = resolveTheme(project.dashboard);
  const canvas = base.canvas;
  const area = contentArea(theme, canvas);
  const pages: Project['widgets'][] = [[]];
  for (const w of project.widgets) {
    const cur = pages[pages.length - 1];
    const tryL = outputLayout(project, [...cur, w], area);
    if (!tryL.overflow.length) cur.push(w);
    else {
      const alone = outputLayout(project, [w], area);
      if (alone.overflow.length) return { views: [base], overflow: base.layout.overflow, splitPossible: 0 }; // 한 쪽에도 안 들어가는 위젯
      pages.push([w]);
    }
  }
  if (pages.length > MAX_PAGES) return { views: [base], overflow: base.layout.overflow, splitPossible: 0 };
  if (!project.capture.split) return { views: [base], overflow: base.layout.overflow, splitPossible: pages.length };
  const views = pages.map((ws) => {
    const layout = outputLayout(project, ws, area);
    return { canvas, layout, output: outputSize(theme, canvas, layout) };
  });
  return { views, overflow: [], splitPossible: pages.length };
}

/** 출력 해상도 배율 (긴 변 기준) */
export function exportScale(s: CaptureSettings, output: CanvasSize): number {
  const long = Math.max(output.width, output.height);
  const target = s.resolution === '4k' ? 3840 : s.resolution === 'print' ? 3508 : s.resolution === 'custom' ? Math.min(8000, Math.max(800, s.customLong ?? 3840)) : long;
  return target / long;
}
export const RESOLUTIONS: { id: NonNullable<CaptureSettings['resolution']>; label: string; hint: string }[] = [
  { id: 'base', label: '기본', hint: 'Full HD 기준' },
  { id: '4k', label: '4K', hint: '긴 변 3840px' },
  { id: 'print', label: '인쇄 300DPI', hint: 'A4 기준 긴 변 3508px' },
  { id: 'custom', label: '사용자 지정', hint: '긴 변 px' },
];
