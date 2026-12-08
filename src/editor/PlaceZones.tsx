'use client';
// 캔버스 위 '넣을 위치' 영역 — 위젯 추가 메뉴가 열려 있을 때만 보인다.
//  · 가장자리 띠(위·아래·왼쪽·오른쪽)와 가운데 표시: 가리키면 예상 자리 미리보기, 누르면 그 위치로 지정
//  · 기존 위젯: 가리키면 '앞 · 옆 · 뒤' 선택 — 그 위젯 기준으로 넣는다
// 넣을 수 없는 위치는 흐리게 표시하고 누를 수 없다. 위치를 고르지 않으면 기본은 자동이다.
import { useMemo, useState } from 'react';
import type { GridFrame } from '@/layout-engine';
import type { LayoutItem } from '@/shared-types';
import type { Intent } from '@/layout-engine/intelligent';
import { useProjectStore } from '@/project-store/store';

type Edge = 'top' | 'bottom' | 'left' | 'right' | 'middle';
const EDGE_LABEL: Record<Edge, string> = { top: '위에', bottom: '아래에', left: '왼쪽에', right: '오른쪽에', middle: '가운데에' };
const REL: { kind: 'before' | 'near' | 'after'; label: string }[] = [
  { kind: 'before', label: '앞' },
  { kind: 'near', label: '옆' },
  { kind: 'after', label: '뒤' },
];

const same = (a: Intent, b: Intent) => a.kind === b.kind && ('target' in a ? 'target' in b && a.target === b.target : true);

export function PlaceZones({ frame, items, rectOf, inv }: { frame: GridFrame; items: LayoutItem[]; rectOf: (it: LayoutItem) => { left: number; top: number; width: number; height: number }; inv: number }) {
  const open = useProjectStore((s) => s.addOpen);
  const probe = useProjectStore((s) => s.addProbe);
  const intent = useProjectStore((s) => s.placeIntent);
  const layout = useProjectStore((s) => s.project.layout);
  const widgets = useProjectStore((s) => s.project.widgets);
  const ghost = useProjectStore((s) => s.placeGhost);
  const [hot, setHot] = useState<string | null>(null);
  const feasible = useMemo(() => {
    if (!open) return null;
    const st = useProjectStore.getState();
    return Object.fromEntries((Object.keys(EDGE_LABEL) as Edge[]).map((e) => [e, st.intentFeasible(probe, { kind: e })])) as Record<Edge, boolean>;
    // 배치·위젯 구성이 바뀌거나 기준 종류가 바뀔 때만 다시 판단
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, probe, layout, widgets.length]);
  if (!open || !feasible) return null;

  const st = useProjectStore.getState();
  const k = Math.min(inv, 2.6);
  const t = Math.round(Math.min(frame.width, frame.height) * 0.085);
  const zones: Record<Edge, { left: number; top: number; width: number; height: number }> = {
    top: { left: frame.x, top: frame.y - t * 0.5, width: frame.width, height: t },
    bottom: { left: frame.x, top: frame.y + frame.height - t * 0.5, width: frame.width, height: t },
    left: { left: frame.x - t * 0.5, top: frame.y + t, width: t, height: frame.height - 2 * t },
    right: { left: frame.x + frame.width - t * 0.5, top: frame.y + t, width: t, height: frame.height - 2 * t },
    middle: { left: frame.x + frame.width / 2 - t * 1.4, top: frame.y + frame.height / 2 - t * 0.5, width: t * 2.8, height: t },
  };
  const enter = (key: string, i: Intent) => {
    setHot(key);
    st.previewAdd(probe, i);
  };
  const leave = () => {
    setHot(null);
    st.previewAdd(null);
  };
  const choose = (i: Intent) => st.setPlaceIntent(same(intent, i) ? { kind: 'auto' } : i);
  const stop = (e: React.PointerEvent | React.MouseEvent) => e.stopPropagation();

  return (
    <div className="ds-zones" data-place-zone="" data-testid="place-zones" onPointerDown={stop} onMouseLeave={leave}>
      {items.map((it) => {
        const r = rectOf(it);
        const w = widgets.find((x) => x.id === it.widgetId);
        const isHot = hot === it.widgetId;
        const sel = 'target' in intent && intent.target === it.widgetId;
        return (
          <div
            key={it.widgetId}
            className={`ds-zone-widget${isHot ? ' hot' : ''}${sel ? ' on' : ''}`}
            style={{ left: r.left, top: r.top, width: r.width, height: r.height }}
            onMouseEnter={() => enter(it.widgetId, { kind: 'near', target: it.widgetId })}
            onClick={(e) => (stop(e), choose({ kind: 'near', target: it.widgetId }))}
            data-testid={`zone-widget-${it.widgetId}`}
          >
            {isHot && ghost === false ? <em className="ds-zone-none" style={{ transform: `scale(${k})` }}>이 위젯 근처에는 공간이 없습니다</em> : null}
            <div className="ds-zone-rel" style={{ transform: `translate(-50%, -50%) scale(${k})` }} role="group" aria-label={`‘${w?.title ?? ''}’ 기준으로 넣기`}>
              {REL.map((r2) => {
                const i: Intent = { kind: r2.kind, target: it.widgetId };
                return (
                  <button
                    key={r2.kind}
                    aria-pressed={same(intent, i)}
                    onMouseEnter={() => enter(it.widgetId, i)}
                    onClick={(e) => (stop(e), choose(i))}
                    data-testid={`zone-${r2.kind}-${it.widgetId}`}
                  >
                    {r2.label}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {(Object.keys(zones) as Edge[]).map((e) => {
        const z = zones[e];
        const ok = feasible[e];
        const on = intent.kind === e;
        return (
          <button
            key={e}
            className={`ds-zone ${e}${on ? ' on' : ''}${ok ? '' : ' off'}`}
            style={z}
            disabled={!ok}
            aria-pressed={on}
            title={ok ? undefined : '이 위치에는 넣을 공간이 없습니다'}
            onMouseEnter={() => ok && enter(e, { kind: e })}
            onClick={(ev) => (stop(ev), ok && choose({ kind: e }))}
            data-testid={`zone-${e}`}
          >
            <span style={{ transform: `scale(${k})` }}>{ok ? EDGE_LABEL[e] : '공간 없음'}</span>
          </button>
        );
      })}
    </div>
  );
}
