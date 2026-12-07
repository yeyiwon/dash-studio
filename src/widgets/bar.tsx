import { scaleBand } from 'd3-scale';
import type { WidgetInstance } from '@/shared-types';
import { formatShort, formatTick, unitLabel } from './format';
import { EmptyState, PAD, TITLE_H, WidgetFrame, tabular, valueScale, type WidgetRenderProps } from './shared';

export function BarWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'bar'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const ramp = theme.palette[widget.style.color];
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 8;
  const aside = `단위 ${unitLabel(d.kind, unit, d.countSuffix)}`;
  if (d.series.length === 0) {
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <EmptyState theme={theme} text="데이터가 없습니다" />
      </WidgetFrame>
    );
  }
  const vals = d.series.map((p) => p.value);
  const last = vals.length - 1;
  const label = (v: number) => formatShort(v, d.kind, unit, d.countSuffix);
  const fill = (i: number) => (i === last ? ramp.solid : ramp.soft);

  if (widget.variant === 'horizontal') {
    const labelW = Math.min(96, bodyW * 0.28);
    const valueW = 64;
    const yb = scaleBand<number>().domain(vals.map((_, i) => i)).range([4, bodyH]).paddingInner(0.32);
    const { scale: x, ticks } = valueScale(vals, [labelW, bodyW - valueW], 3);
    const zero = x(0);
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, ...tabular }}>
          {ticks.map((t) => (
            <line key={t} x1={x(t)} x2={x(t)} y1={0} y2={bodyH} stroke={theme.color.hairline} strokeDasharray={t === 0 ? undefined : '3 5'} />
          ))}
          {d.series.map((p, i) => {
            const v = p.value;
            const x0 = Math.min(zero, x(v));
            const w = Math.abs(x(v) - zero);
            const by = yb(i)!;
            const bh = yb.bandwidth();
            return (
              <g key={i}>
                <text x={labelW - 12} y={by + bh / 2 + 5} textAnchor="end" fontSize={13.5} fill={i === last ? theme.color.ink : theme.color.muted} fontWeight={i === last ? 600 : 400}>
                  {p.label}
                </text>
                <rect x={x0} y={by} width={Math.max(w, 1)} height={bh} rx={Math.min(6, bh / 2)} fill={fill(i)} />
                <text x={Math.max(x(v), zero) + 8} y={by + bh / 2 + 5} fontSize={13.5} fontWeight={i === last ? 650 : 500} fill={i === last ? ramp.ink : theme.color.inkSoft}>
                  {label(v)}
                </text>
              </g>
            );
          })}
        </svg>
      </WidgetFrame>
    );
  }

  const axisW = 52;
  const bottom = 26;
  const top = 22;
  const xb = scaleBand<number>().domain(vals.map((_, i) => i)).range([axisW + 6, bodyW]).paddingInner(0.36).paddingOuter(0.12);
  const { scale: y, ticks } = valueScale(vals, [bodyH - bottom, top], 4);
  const zero = y(0);
  const bw = xb.bandwidth();
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={aside}>
      <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, ...tabular }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={axisW} x2={bodyW} y1={y(t)} y2={y(t)} stroke={theme.color.hairline} strokeDasharray={t === 0 ? undefined : '3 5'} />
            <text x={axisW - 10} y={y(t) + 4} textAnchor="end" fontSize={12.5} fill={theme.color.muted}>
              {formatTick(t, d.kind, unit, d.countSuffix)}
            </text>
          </g>
        ))}
        {d.series.map((p, i) => {
          const v = p.value;
          const y0 = Math.min(zero, y(v));
          const h = Math.abs(y(v) - zero);
          const bx = xb(i)!;
          return (
            <g key={i}>
              <rect x={bx} y={y0} width={bw} height={Math.max(h, 1)} rx={Math.min(6, bw / 2)} fill={fill(i)} />
              <text x={bx + bw / 2} y={v >= 0 ? y(v) - 8 : y(v) + 16} textAnchor="middle" fontSize={13} fontWeight={i === last ? 650 : 500} fill={i === last ? ramp.ink : theme.color.inkSoft}>
                {label(v)}
              </text>
              <text x={bx + bw / 2} y={bodyH - 4} textAnchor="middle" fontSize={12.5} fill={i === last ? theme.color.ink : theme.color.muted} fontWeight={i === last ? 600 : 400}>
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
    </WidgetFrame>
  );
}
