'use client';
// Dashboard Renderer — 편집 화면, Capture Mode, PNG 출력이 모두 이 컴포넌트 하나를 쓴다.
// 편집 전용 UI(선택 테두리, 핸들)는 여기에 넣지 않는다. 편집기가 별도 오버레이로 그린다.
import { memo, useEffect, useMemo, useRef } from 'react';
import { MaterialLayer, OpticsEnv } from '@/design-system/MaterialLayer';
import { parseBackdrop } from '@/design-system/optics';
import { DENSITIES } from '@/theme-engine';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { CollectionId, LayoutItem, Project, WidgetInstance } from '@/shared-types';
import { widgetTheme } from '@/design-system';
import { cellRect } from '@/layout-engine';
import { frameFor, type RenderView } from '@/canvas';
import { resolveTheme, type DashboardTheme } from '@/theme-engine';
import { getDefinition } from '@/widgets/registry';
import { MotionEnv } from '@/widgets/shared';
import { boundWidget } from '@/data-engine';

export type RenderMode = 'edit' | 'workspace' | 'capture' | 'export';


/**
 * 위젯 하나를 그린다. theme은 캔버스 테마이고, 위젯의 컬렉션·재질·강조색을 반영한
 * 위젯 전용 테마를 여기서 만든다. 편집·캡처·출력·갤러리 미리보기가 모두 이 컴포넌트를 쓴다.
 */
export const WidgetView = memo(function WidgetView({
  widget,
  width,
  height,
  theme,
  collection = 'pearl',
  index = 0,
}: {
  widget: WidgetInstance;
  width: number;
  height: number;
  theme: DashboardTheme;
  collection?: CollectionId;
  index?: number;
}) {
  const def = getDefinition(widget.type);
  const C = def.Component as React.ComponentType<{ widget: WidgetInstance; width: number; height: number; theme: DashboardTheme }>;
  const wt = useMemo(() => widgetTheme(theme, widget, collection, index), [theme, widget, collection, index]);
  // 정보 밀도 × 위젯 글자 배율: 위젯 크기는 그대로 두고 안쪽 요소(글자·여백·그래프 요소)만 비례해 줄이거나 키운다
  const dens = DENSITIES.find((d) => d.id === theme.surface?.density)?.scale ?? 1;
  const fs = widget.style.tune?.fontScale;
  const k = Math.max(0.82, Math.min(1.3, dens * (fs ? Math.max(0.85, Math.min(1.25, fs)) : 1)));
  const optics = wt.frame.optics;
  const layer = optics ? <MaterialLayer spec={optics} width={width} height={height} radius={wt.radius.widget * k} /> : null;
  if (Math.abs(k - 1) < 0.005) {
    return layer ? (
      <>
        {layer}
        <C widget={widget} width={width} height={height} theme={wt} />
      </>
    ) : (
      <C widget={widget} width={width} height={height} theme={wt} />
    );
  }
  return (
    <>
      {layer}
      <div style={{ position: 'absolute', left: 0, top: 0, width: width / k, height: height / k, transform: `scale(${k})`, transformOrigin: '0 0' }}>
        <C widget={widget} width={width / k} height={height / k} theme={wt} />
      </div>
    </>
  );
});

const spring = { type: 'spring', stiffness: 380, damping: 36, mass: 0.9 } as const;

function Header({ project, theme }: { project: Project; theme: DashboardTheme }) {
  const d = project.dashboard;
  const r = d.report ?? {};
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, fontWeight: 600, color: theme.color.muted, marginBottom: 10, letterSpacing: '0.01em', minHeight: 18 }}>
          {r.logo ? <img src={r.logo} alt="" style={{ height: 22, maxWidth: 120, objectFit: 'contain' }} /> : null}
          {r.company ? <span style={{ color: theme.color.inkSoft, fontWeight: 700 }}>{r.company}</span> : null}
          {r.company && d.subtitle ? <span style={{ width: 1, height: 12, background: theme.color.hairline }} /> : null}
          <span>{d.subtitle}</span>
        </div>
        <div style={{ fontSize: 44, lineHeight: 1.05, fontWeight: 700, color: theme.color.ink, letterSpacing: '-0.03em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {d.title}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: 'none', paddingBottom: 4 }}>
        {r.confidential ? (
          <span style={{ fontSize: 13, fontWeight: 700, color: theme.color.negative, border: `1.5px solid ${theme.color.negative}`, padding: '4px 9px', borderRadius: 4 }} data-confidential="">
            {r.confidential}
          </span>
        ) : null}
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
            예시 데이터
          </span>
        ) : null}
        <span style={{ fontSize: 18, fontWeight: 500, color: theme.color.inkSoft, fontVariantNumeric: 'tabular-nums' }}>{d.period}</span>
      </div>
    </div>
  );
}

export interface DashboardRendererProps {
  project: Project;
  /** 어떤 캔버스·배치로 그릴지. resolveView()로 만든다 */
  view: RenderView;
  mode: RenderMode;
  onSelect?: (id: string | null) => void;
  /** 여러 쪽 출력의 쪽 번호 */
  page?: { index: number; total: number } | null;
  /** 드래그 중 들어 올린 위젯: 원래 칸에서 (dx, dy)만큼 포인터를 따라간다 (편집 모드 전용) */
  lift?: { id: string; dx: number; dy: number } | null;
}

export function DashboardRenderer({ project, view, mode, onSelect, lift, page }: DashboardRendererProps) {
  const rep = project.dashboard.report ?? {};
  const footLeft = [
    project.dashboard.showDemoBadge ? '예시 데이터 · 실제 회사 자료가 아닙니다' : '',
    rep.source ? `출처 ${rep.source}` : '',
    rep.asOf ? `데이터 기준일 ${rep.asOf}` : '',
    rep.unitNote ? rep.unitNote : '',
    rep.note ?? '',
  ].filter(Boolean);
  const footRight = [rep.author ? `작성 ${rep.author}` : '', rep.writtenAt ? `작성일 ${rep.writtenAt}` : '', rep.pageNumbers ? `${page?.index ?? 1} / ${page?.total ?? 1}` : '', rep.hideBrand ? '' : 'DASH STUDIO'].filter(Boolean);
  const theme = resolveTheme(project.dashboard);
  const frame = frameFor(theme, view.canvas, view.layout);
  const reduce = useReducedMotion();
  const animate = mode === 'edit' && !reduce;
  // 그래프 모양·디자인이 바뀐 위젯은 새 모습이 부드럽게 떠오른다(자리·크기는 바깥 스프링이 맡는다). DOM 구조는 바꾸지 않는다
  const nodes = useRef(new Map<string, HTMLDivElement>());
  const looks = useRef(new Map<string, string>());
  useEffect(() => {
    const seen = new Set<string>();
    for (const w of project.widgets) {
      const sig = `${w.type}|${w.variant}|${w.style.design ?? ''}|${w.style.material ?? ''}|${w.style.color}`;
      const prev = looks.current.get(w.id);
      looks.current.set(w.id, sig);
      seen.add(w.id);
      const inner = nodes.current.get(w.id)?.firstElementChild as HTMLElement | null | undefined;
      if (animate && prev !== undefined && prev !== sig && inner?.animate) inner.animate([{ opacity: 0.15, transform: 'scale(0.985)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
    }
    for (const id of [...looks.current.keys()]) if (!seen.has(id)) looks.current.delete(id);
  }, [project.widgets, animate]);
  // 데이터 소스에 연결된 위젯은 여기서 값을 계산한다 → 편집·캡처·PNG가 같은 값을 그린다
  const bound = useMemo(() => project.widgets.map((w) => boundWidget(w, project.dataSources)), [project.widgets, project.dataSources]);
  const byId = new Map(bound.map((w) => [w.id, w]));
  const collection = project.dashboard.style?.collection ?? 'pearl';
  const items = view.layout.items.filter((it) => byId.has(it.widgetId));
  // 광학 재질이 굴절시킬 '위젯 뒤' 배경 — 화면에 그린 배경과 같은 값을 해석한다
  const backdrop = useMemo(() => parseBackdrop(theme.color.background, theme.color.backgroundGlow, view.output.width, view.output.height), [theme.color.background, theme.color.backgroundGlow, view.output.width, view.output.height]);

  return (
    <MotionEnv.Provider value={animate}>
    <div
      data-dashboard-root=""
      data-render-mode={mode}
      onPointerDown={mode === 'edit' ? (e) => e.target === e.currentTarget && onSelect?.(null) : undefined}
      style={{
        position: 'relative',
        width: view.output.width,
        height: view.output.height,
        background: `${theme.color.backgroundGlow}, ${theme.color.background}`,
        fontFamily: theme.font,
        color: theme.color.ink,
        overflow: 'hidden',
        WebkitFontSmoothing: 'antialiased',
      }}
    >
      {/^#[0-9a-f]{6}$/i.test(rep.brandColor ?? '') ? <div aria-hidden data-brand-band="" style={{ position: 'absolute', left: 0, top: 0, right: 0, height: 6, background: rep.brandColor }} /> : null}
      <Header project={project} theme={theme} />
      <AnimatePresence initial={false}>
        {items.map((it: LayoutItem) => {
          const w = byId.get(it.widgetId)!;
          const r = cellRect(frame, it);
          const common = {
            'data-widget-id': w.id,
            'data-widget-type': w.type,
            onPointerDown: mode === 'edit' ? (e: React.PointerEvent) => (e.stopPropagation(), onSelect?.(w.id)) : undefined,
            // Workspace: 눌러서 상세 보기 (키보드로도)
            onClick: mode === 'workspace' ? () => onSelect?.(w.id) : undefined,
            onKeyDown: mode === 'workspace' ? (e: React.KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect?.(w.id)) : undefined,
            tabIndex: mode === 'workspace' ? 0 : undefined,
            role: mode === 'workspace' ? 'button' : undefined,
            'aria-label': mode === 'workspace' ? `${w.title} 상세 보기` : undefined,
            style: { position: 'absolute' as const, cursor: mode === 'edit' || mode === 'workspace' ? 'pointer' : undefined },
          };
          const content = (
            <OpticsEnv.Provider value={{ backdrop, x: r.left, y: r.top }}>
              <WidgetView widget={w} width={r.width} height={r.height} theme={theme} collection={collection} index={bound.indexOf(w)} />
            </OpticsEnv.Provider>
          );
          // 추가: 제자리에서 살짝 커지며 나타남 / 이동·크기 변경: 스프링 / 삭제: 줄어들며 사라짐
          const lifted = lift?.id === w.id;
          return animate ? (
            <motion.div
              key={w.id}
              ref={(el: HTMLDivElement | null) => {
                if (el) nodes.current.set(w.id, el);
                else nodes.current.delete(w.id);
              }}
              {...common}
              data-lifted={lifted || undefined}
              style={{ ...common.style, zIndex: lifted ? 20 : undefined }}
              initial={{ left: r.left, top: r.top, width: r.width, height: r.height, opacity: 0, scale: 0.94, x: 0, y: 0 }}
              animate={{
                left: r.left,
                top: r.top,
                width: r.width,
                height: r.height,
                opacity: 1,
                // 들어 올림: 살짝 커지고 기울며 깊은 그림자 (실제 물체를 집어 든 느낌)
                scale: lifted ? 1.04 : 1,
                rotate: lifted ? -0.6 : 0,
                x: lifted ? lift!.dx : 0,
                y: lifted ? lift!.dy : 0,
                filter: lifted ? 'drop-shadow(0 34px 40px rgba(20, 24, 40, 0.32))' : 'drop-shadow(0 0px 0px rgba(20, 24, 40, 0))',
              }}
              exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.16 } }}
              transition={lifted ? { ...spring, x: { duration: 0 }, y: { duration: 0 } } : spring}
            >
              {content}
            </motion.div>
          ) : (
            <div key={w.id} {...common} style={{ ...common.style, left: r.left, top: r.top, width: r.width, height: r.height }}>
              {content}
            </div>
          );
        })}
      </AnimatePresence>
      <div
        style={{
          position: 'absolute',
          left: theme.space.padX,
          right: theme.space.padX,
          bottom: 18,
          display: 'flex',
          justifyContent: 'space-between',
          gap: 24,
          fontSize: 12.5,
          color: theme.color.muted,
        }}
      >
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }} data-report-foot="">{footLeft.join('  ·  ')}</span>
        <span style={{ display: 'flex', gap: 16, flex: 'none', fontVariantNumeric: 'tabular-nums' }}>
          {footRight.map((t) => (
            <span key={t} style={t === 'DASH STUDIO' ? { letterSpacing: '0.06em', fontWeight: 600 } : undefined} data-page={/\d+ \/ \d+/.test(t) || undefined}>
              {t}
            </span>
          ))}
        </span>
      </div>
    </div>
    </MotionEnv.Provider>
  );
}
