import { area, line, curveMonotoneX, curveLinear } from 'd3-shape';
import { scalePoint } from 'd3-scale';
import type { WidgetInstance } from '@/shared-types';
import { formatShort, formatTick, unitLabel } from './format';
import { gridLine, EmptyState, PAD, TITLE_H, WidgetFrame, tabular, valueScale, type WidgetRenderProps } from './shared';

export function AreaWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'area'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const ramp = theme.palette[widget.style.color];
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 8;
  const aside = `단위 ${unitLabel(d.kind, unit, d.countSuffix)}`;
  if (d.series.length < 2) {
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <EmptyState theme={theme} text="데이터 포인트가 2개 이상 필요합니다" />
      </WidgetFrame>
    );
  }
  const vals = d.series.map((p) => p.value);
  const axisW = 56;
  const bottom = 26;
  const plotW = bodyW - axisW;
  const plotH = bodyH - bottom - 14;
  const { scale: y, ticks } = valueScale(vals, [plotH + 14, 14], 4);
  const x = scalePoint<number>().domain(vals.map((_, i) => i)).range([axisW + 10, bodyW - 14]);
  const smooth = widget.variant !== 'linear';
  const curve = smooth ? curveMonotoneX : curveLinear;
  const base = y(Math.max(0, y.domain()[0]));
  const areaPath = area<number>().x((_, i) => x(i)!).y0(base).y1((v) => y(v)).curve(curve)(vals) ?? '';
  const linePath = line<number>().x((_, i) => x(i)!).y((v) => y(v)).curve(curve)(vals) ?? '';
  const gid = `g-${widget.id}`;
  const last = vals.length - 1;
  const maxI = vals.indexOf(Math.max(...vals));
  const labelEvery = Math.ceil(vals.length / Math.max(2, Math.floor(plotW / 64)));

  return (
    <WidgetFrame theme={theme} title={widget.title} aside={aside}>
      <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, overflow: 'visible', ...tabular }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ramp.solid} stopOpacity={smooth ? 0.28 : 0.16} />
            <stop offset="100%" stopColor={ramp.solid} stopOpacity={smooth ? 0.02 : 0.16} />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={axisW} x2={bodyW} y1={y(t)} y2={y(t)} {...(gridLine(theme, t === 0) ?? { stroke: 'transparent' })} />
            <text x={axisW - 10} y={y(t) + 4} textAnchor="end" fontSize={12.5} fill={theme.color.muted}>
              {formatTick(t, d.kind, unit, d.countSuffix)}
            </text>
          </g>
        ))}
        {theme.chart.area === 'none' ? null : <path d={areaPath} fill={theme.chart.area === 'flat' ? ramp.soft : `url(#${gid})`} />}
        {theme.chart.glow ? (
          <>
            <path d={linePath} fill="none" stroke={ramp.solid} strokeWidth={theme.chart.stroke * 5} strokeOpacity={0.12} strokeLinejoin="round" strokeLinecap="round" />
            <path d={linePath} fill="none" stroke={ramp.solid} strokeWidth={theme.chart.stroke * 2.4} strokeOpacity={0.25} strokeLinejoin="round" strokeLinecap="round" />
          </>
        ) : null}
        <path d={linePath} fill="none" stroke={ramp.solid} strokeWidth={theme.chart.stroke} strokeLinejoin="round" strokeLinecap="round" />
        {!smooth &&
          vals.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill={theme.color.surface} stroke={ramp.solid} strokeWidth={2} />)}
        {d.series.map((p, i) =>
          i % labelEvery === 0 || i === last ? (
            <text key={i} x={x(i)} y={bodyH - 4} textAnchor="middle" fontSize={12.5} fill={i === last ? theme.color.ink : theme.color.muted} fontWeight={i === last ? 600 : 400}>
              {p.label}
            </text>
          ) : null,
        )}
        {maxI !== last && !smooth ? (
          <text x={x(maxI)} y={y(vals[maxI]) - 12} textAnchor="middle" fontSize={12.5} fill={theme.color.inkSoft}>
            {formatShort(vals[maxI], d.kind, unit, d.countSuffix)}
          </text>
        ) : null}
        <circle cx={x(last)} cy={y(vals[last])} r={5.5} fill={ramp.solid} stroke={theme.color.surface} strokeWidth={2.5} />
        <g transform={`translate(${x(last)! - 8}, ${y(vals[last]) - 16})`}>
          <text textAnchor="end" fontSize={15} fontWeight={650} fill={ramp.ink}>
            {formatShort(vals[last], d.kind, unit, d.countSuffix)}
          </text>
        </g>
      </svg>
    </WidgetFrame>
  );
}
