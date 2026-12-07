'use client';
// Dashboard Renderer — 편집 화면, Capture Mode, PNG 출력이 모두 이 컴포넌트 하나를 쓴다.
// 편집 전용 UI(선택 테두리, 핸들)는 여기에 넣지 않는다. 편집기가 별도 오버레이로 그린다.
import { memo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { LayoutItem, Project, WidgetInstance } from '@/shared-types';
import { cellRect, type GridFrame } from '@/layout-engine';
import { getTheme, type DashboardTheme } from '@/theme-engine';
import { getDefinition } from '@/widgets/registry';

export type RenderMode = 'edit' | 'capture' | 'export';

export function gridFrame(theme: DashboardTheme): GridFrame {
  const s = theme.space;
  const y = s.padTop + s.header + s.headerGap;
  return {
    x: s.padX,
    y,
    width: theme.canvas.width - s.padX * 2,
    height: theme.canvas.height - y - s.padBottom,
    gap: s.gap,
  };
}

export const WidgetView = memo(function WidgetView({ widget, width, height, theme }: { widget: WidgetInstance; width: number; height: number; theme: DashboardTheme }) {
  const def = getDefinition(widget.type);
  const C = def.Component as React.ComponentType<{ widget: WidgetInstance; width: number; height: number; theme: DashboardTheme }>;
  return <C widget={widget} width={width} height={height} theme={theme} />;
});

const spring = { type: 'spring', stiffness: 380, damping: 36, mass: 0.9 } as const;

function Header({ project, theme }: { project: Project; theme: DashboardTheme }) {
  const d = project.dashboard;
  const s = theme.space;
  return (
    <div
      style={{
        position: 'absolute',
        left: s.padX,
        right: s.padX,
        top: s.padTop,
        height: s.header,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: theme.color.muted, marginBottom: 10, letterSpacing: '0.01em' }}>{d.subtitle}</div>
        <div style={{ fontSize: 44, lineHeight: 1.05, fontWeight: 700, color: theme.color.ink, letterSpacing: '-0.03em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {d.title}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: 'none', paddingBottom: 4 }}>
        {d.showDemoBadge ? (
          <span
            style={{
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: '0.08em',
              color: theme.palette.amethyst.ink,
              background: theme.palette.amethyst.soft,
              padding: '6px 10px',
              borderRadius: 6,
            }}
          >
            DEMO DATA
          </span>
        ) : null}
        <span style={{ fontSize: 18, fontWeight: 500, color: theme.color.inkSoft, fontVariantNumeric: 'tabular-nums' }}>{d.period}</span>
      </div>
    </div>
  );
}

export interface DashboardRendererProps {
  project: Project;
  mode: RenderMode;
  onSelect?: (id: string | null) => void;
}

export function DashboardRenderer({ project, mode, onSelect }: DashboardRendererProps) {
  const theme = getTheme(project.dashboard.themeId);
  const frame = gridFrame(theme);
  const reduce = useReducedMotion();
  const animate = mode === 'edit' && !reduce;
  const byId = new Map(project.widgets.map((w) => [w.id, w]));
  const items = project.layout.items.filter((it) => byId.has(it.widgetId));

  return (
    <div
      data-dashboard-root=""
      data-render-mode={mode}
      onPointerDown={mode === 'edit' ? (e) => e.target === e.currentTarget && onSelect?.(null) : undefined}
      style={{
        position: 'relative',
        width: theme.canvas.width,
        height: theme.canvas.height,
        background: `${theme.color.backgroundGlow}, ${theme.color.background}`,
        fontFamily: theme.font,
        color: theme.color.ink,
        overflow: 'hidden',
        WebkitFontSmoothing: 'antialiased',
      }}
    >
      <Header project={project} theme={theme} />
      {items.map((it: LayoutItem) => {
        const w = byId.get(it.widgetId)!;
        const r = cellRect(frame, it);
        const common = {
          'data-widget-id': w.id,
          'data-widget-type': w.type,
          onPointerDown: mode === 'edit' ? (e: React.PointerEvent) => (e.stopPropagation(), onSelect?.(w.id)) : undefined,
          style: { position: 'absolute' as const, cursor: mode === 'edit' ? 'pointer' : undefined },
        };
        const content = <WidgetView widget={w} width={r.width} height={r.height} theme={theme} />;
        return animate ? (
          <motion.div key={w.id} {...common} initial={false} animate={{ left: r.left, top: r.top, width: r.width, height: r.height }} transition={spring}>
            {content}
          </motion.div>
        ) : (
          <div key={w.id} {...common} style={{ ...common.style, left: r.left, top: r.top, width: r.width, height: r.height }}>
            {content}
          </div>
        );
      })}
      <div
        style={{
          position: 'absolute',
          left: theme.space.padX,
          right: theme.space.padX,
          bottom: 18,
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 12.5,
          color: theme.color.muted,
        }}
      >
        <span>{project.dashboard.showDemoBadge ? 'Demo Data · 실제 회사 자료가 아닌 예시 데이터입니다' : ''}</span>
        <span style={{ letterSpacing: '0.06em', fontWeight: 600 }}>DASH STUDIO</span>
      </div>
    </div>
  );
}
