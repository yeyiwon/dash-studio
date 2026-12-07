import { arc, pie, type PieArcDatum } from 'd3-shape';
import type { SeriesPoint, WidgetInstance } from '@/shared-types';
import { formatShort, formatValue, unitLabel } from './format';
import { EmptyState, PAD, TITLE_H, WidgetFrame, tabular, type WidgetRenderProps } from './shared';

export function DonutWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'donut'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 8;
  const segs = d.segments.filter((s) => Number.isFinite(s.value) && s.value > 0);
  const total = segs.reduce((a, s) => a + s.value, 0);
  const aside = `단위 ${unitLabel(d.kind, unit, d.countSuffix)}`;
  if (total <= 0) {
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <EmptyState theme={theme} text="0보다 큰 항목이 필요합니다" />
      </WidgetFrame>
    );
  }
  const colors = theme.categorical;
  const semi = widget.variant === 'semi';
  const pct = (v: number) => ((v / total) * 100).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const totalF = formatValue(total, d.kind, unit, d.countSuffix);

  const legend = (cols: number, rowGap: number, fontSize: number) => (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, rowGap, columnGap: 18, ...tabular }}>
      {segs.map((s, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: '10px 1fr auto auto', alignItems: 'center', columnGap: 10, fontSize }}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: colors[i % colors.length] }} />
          <span style={{ color: theme.color.inkSoft, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.label}</span>
          <span style={{ color: theme.color.muted }}>{formatShort(s.value, d.kind, unit, d.countSuffix)}</span>
          <span style={{ color: theme.color.ink, fontWeight: 600, minWidth: 46, textAlign: 'right' }}>{pct(s.value)}%</span>
        </div>
      ))}
    </div>
  );

  const pieGen = pie<SeriesPoint>().value((s) => s.value).sort(null);

  if (semi) {
    const legendRows = Math.ceil(segs.length / 2);
    const legendH = legendRows * 26;
    const r = Math.max(40, Math.min(bodyW / 2 - 8, bodyH - legendH - 24));
    const inner = r * 0.68;
    const arcs = pieGen.startAngle(-Math.PI / 2).endAngle(Math.PI / 2).padAngle(0.012)(segs);
    const gen = arc<PieArcDatum<SeriesPoint>>().innerRadius(inner).outerRadius(r).cornerRadius(3);
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <svg width={bodyW} height={r + 8} style={{ position: 'absolute', left: 0, top: 8 }}>
          <g transform={`translate(${bodyW / 2}, ${r + 4})`}>
            {arcs.map((a, i) => (
              <path key={i} d={gen(a) ?? ''} fill={colors[i % colors.length]} />
            ))}
          </g>
        </svg>
        <div style={{ position: 'absolute', left: 0, right: 0, top: r - inner * 0.55, textAlign: 'center', ...tabular }}>
          <div style={{ fontSize: 13, color: theme.color.muted }}>합계</div>
          <div style={{ fontSize: Math.max(22, inner * 0.34), fontWeight: 650, color: theme.color.ink, letterSpacing: '-0.02em' }}>
            <span style={{ fontSize: '0.55em', color: theme.color.muted, fontWeight: 500 }}>{totalF.prefix}</span>
            {totalF.number}
            <span style={{ fontSize: '0.5em', marginLeft: 2 }}>{totalF.suffix}</span>
          </div>
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>{legend(2, 10, 13.5)}</div>
      </WidgetFrame>
    );
  }

  const r = Math.max(40, Math.min(bodyH / 2 - 4, bodyW * 0.24));
  const inner = r * 0.62;
  const arcs = pieGen.startAngle(0).endAngle(Math.PI * 2).padAngle(0.012)(segs);
  const gen = arc<PieArcDatum<SeriesPoint>>().innerRadius(inner).outerRadius(r).cornerRadius(3);
  const donutW = r * 2 + 8;
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={aside}>
      <div style={{ position: 'absolute', inset: '8px 0 0 0', display: 'flex', alignItems: 'center', gap: 28 }}>
        <div style={{ position: 'relative', width: donutW, height: donutW, flex: 'none' }}>
          <svg width={donutW} height={donutW}>
            <g transform={`translate(${donutW / 2}, ${donutW / 2})`}>
              {arcs.map((a, i) => (
                <path key={i} d={gen(a) ?? ''} fill={colors[i % colors.length]} />
              ))}
            </g>
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', ...tabular }}>
            <div>
              <div style={{ fontSize: 13, color: theme.color.muted }}>합계</div>
              <div style={{ fontSize: Math.max(18, inner * 0.36), fontWeight: 650, color: theme.color.ink, letterSpacing: '-0.02em' }}>
                {totalF.number}
                <span style={{ fontSize: '0.5em', marginLeft: 2 }}>{totalF.suffix}</span>
              </div>
            </div>
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>{legend(1, 12, 14)}</div>
      </div>
    </WidgetFrame>
  );
}
