'use client';
// 그래프 디자인 선택: 같은 위젯·같은 데이터(연결 데이터 포함)를 각 Variant로 실제 렌더해 비교한다.
import { memo, useMemo } from 'react';
import type { DataSource, WidgetInstance } from '@/shared-types';
import { useProjectStore } from '@/project-store/store';
import { WidgetView } from '@/dashboard-renderer/DashboardRenderer';
import { resolveTheme } from '@/theme-engine';
import { boundWidget } from '@/data-engine';
import { getDefinition } from '@/widgets/registry';
import { rememberLook } from './StyleTools';

const NO_SOURCES: DataSource[] = [];
const PW = 420;
const PH = 270;

export function VariantPicker({ widget, ids }: { widget: WidgetInstance; ids?: string[] }) {
  const dashboard = useProjectStore((s) => s.project.dashboard);
  const sources = useProjectStore((s) => s.project.dataSources ?? NO_SOURCES);
  const theme = useMemo(() => resolveTheme(dashboard), [dashboard]);
  const collection = dashboard.style?.collection ?? 'pearl';
  const w = useMemo(() => boundWidget(widget, sources), [widget, sources]);
  const def = getDefinition(widget.type);
  return (
    <div className="ds-variants" role="radiogroup" aria-label="그래프 디자인" onMouseLeave={() => useProjectStore.getState().setPreview(null)}>
      {def.variants.map((v) => (
        <button
          key={v.id}
          role="radio"
          aria-checked={widget.variant === v.id}
          onMouseEnter={() => useProjectStore.getState().setPreview({ ids: ids ?? [widget.id], patch: { variant: v.id } })}
          onClick={() => {
            useProjectStore.getState().applyStyle(ids ?? [widget.id], { variant: v.id });
            rememberLook({ ...widget, variant: v.id });
          }}
          data-testid={`variant-${v.id}`}
          title={v.label}
        >
          <Preview widget={w} variant={v.id} theme={theme} collection={collection} />
          <span>{v.label}</span>
        </button>
      ))}
    </div>
  );
}

const Preview = memo(function Preview({ widget, variant, theme, collection }: { widget: WidgetInstance; variant: string; theme: ReturnType<typeof resolveTheme>; collection: NonNullable<NonNullable<WidgetInstance['style']['design']>> | 'pearl' | 'chromatic' | 'swiss' | 'orbital' }) {
  const vw = useMemo(() => ({ ...widget, variant }) as WidgetInstance, [widget, variant]);
  return (
    <div className="pv" aria-hidden>
      <div style={{ width: PW, height: PH, transform: `scale(${124 / PW})`, transformOrigin: '0 0', position: 'relative' }}>
        <WidgetView widget={vw} width={PW} height={PH} theme={theme} collection={collection === 'auto' ? 'pearl' : collection} />
      </div>
    </div>
  );
});
