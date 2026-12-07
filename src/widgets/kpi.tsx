import { line, curveMonotoneX } from 'd3-shape';
import { scaleLinear } from 'd3-scale';
import type { WidgetInstance } from '@/shared-types';
import { formatFull, formatValue, percentChange } from './format';
import { PAD, TITLE_H, WidgetFrame, tabular, type WidgetRenderProps } from './shared';

export function KpiWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'kpi'>>) {
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const f = formatValue(d.value, d.kind, widget.style.currencyUnit, d.countSuffix);
  const change = percentChange(d.value, d.previous);
  const good = change === null ? null : d.polarity === 'up-good' ? change >= 0 : change <= 0;
  const deltaColor = good === null ? theme.color.muted : good ? theme.color.positive : theme.color.negative;
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const spark = widget.variant === 'sparkline' && d.series.length >= 2;

  const numberSize = Math.max(40, Math.min(spark ? bodyH * 0.36 : bodyH * 0.5, bodyW / Math.max(4, f.number.length * 0.62 + 1.6), 112));

  const delta =
    change === null ? null : (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: theme.color.muted, ...tabular }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '3px 9px',
            borderRadius: 7,
            background: good ? 'rgba(31,157,122,0.1)' : 'rgba(217,83,79,0.1)',
            color: deltaColor,
            fontWeight: 600,
          }}
        >
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
            <path d={change >= 0 ? 'M5 1L9.5 8.5H0.5Z' : 'M5 9L0.5 1.5H9.5Z'} fill={deltaColor} />
          </svg>
          {Math.abs(change).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
        </span>
        <span>
          전월 {formatFull(d.previous!, d.kind, widget.style.currencyUnit, d.countSuffix)}
        </span>
      </div>
    );

  let sparkEl = null;
  if (spark) {
    const sh = Math.max(36, bodyH * 0.34);
    const xs = scaleLinear().domain([0, d.series.length - 1]).range([4, bodyW - 6]);
    const vals = d.series.map((p) => p.value);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const ys = scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([sh - 6, 6]);
    const path = line<number>().x((_, i) => xs(i)).y((v) => ys(v)).curve(curveMonotoneX)(vals) ?? '';
    const lastX = xs(vals.length - 1);
    const lastY = ys(vals[vals.length - 1]);
    sparkEl = (
      <svg width={bodyW} height={sh} style={{ position: 'absolute', left: 0, bottom: 0 }} aria-hidden>
        <path d={path} fill="none" stroke={ramp.solid} strokeWidth={2.25} strokeLinecap="round" />
        <circle cx={lastX} cy={lastY} r={4.5} fill={theme.color.surface} stroke={ramp.solid} strokeWidth={2.25} />
      </svg>
    );
  }

  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: spark ? 'flex-start' : 'flex-end', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, color: theme.color.ink, lineHeight: 1, marginTop: spark ? 10 : 0, ...tabular }}>
          {f.prefix ? (
            <span style={{ fontSize: numberSize * 0.42, fontWeight: 500, color: theme.color.muted, marginRight: 4 }}>{f.prefix}</span>
          ) : null}
          <span style={{ fontSize: numberSize, fontWeight: 650, letterSpacing: '-0.035em' }}>{f.number}</span>
          {f.suffix ? <span style={{ fontSize: numberSize * 0.4, fontWeight: 600, color: theme.color.inkSoft, marginLeft: 2 }}>{f.suffix}</span> : null}
        </div>
        {delta}
      </div>
      {sparkEl}
    </WidgetFrame>
  );
}
