import { area, line, curveMonotoneX } from 'd3-shape';
import { scaleLinear } from 'd3-scale';
import type { WidgetInstance } from '@/shared-types';
import { formatFull, formatShort, formatValue, percentChange } from './format';
import { PAD, TITLE_H, WidgetFrame, densityOf, tabular, type WidgetRenderProps } from './shared';

/**
 * KPI — 크기에 따라 정보가 달라진다.
 *  compact: 숫자 + 증감 / regular: + 전월 값(추이선 variant는 작은 추이선) /
 *  expanded: 숫자 위, 아래에 추이 그래프(에디토리얼=막대, 추이선=영역)와 기간 라벨
 */
export function KpiWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'kpi'>>) {
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const unit = widget.style.currencyUnit;
  const f = formatValue(d.value, d.kind, unit, d.countSuffix);
  const change = percentChange(d.value, d.previous);
  const good = change === null ? null : d.polarity === 'up-good' ? change >= 0 : change <= 0;
  const deltaColor = good === null ? theme.color.muted : good ? theme.color.positive : theme.color.negative;
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const density = densityOf(width, height);
  const hasSeries = d.series.length >= 2;
  const chart = hasSeries && (density === 'expanded' || (widget.variant === 'sparkline' && density === 'regular'));
  const chartH = !chart ? 0 : density === 'expanded' ? Math.max(90, bodyH * 0.5) : Math.max(36, bodyH * 0.34);

  const avail = bodyH - chartH - (change === null ? 0 : 40) - 12;
  const fitByWidth = bodyW / Math.max(4, f.number.length * 0.62 + (f.prefix ? 0.7 : 0) + (f.suffix ? 0.9 : 0));
  const numberSize = Math.max(30, Math.min(avail * 0.92, fitByWidth, density === 'expanded' ? 132 : 104));

  const delta =
    change === null ? null : (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: theme.color.muted, ...tabular, whiteSpace: 'nowrap' }}>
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
        {density !== 'compact' ? <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>전월 {formatFull(d.previous!, d.kind, unit, d.countSuffix)}</span> : null}
      </div>
    );

  let chartEl = null;
  if (chart) {
    const vals = d.series.map((p) => p.value);
    const labelH = density === 'expanded' ? 22 : 0;
    const ch = chartH - labelH;
    if (density === 'expanded' && widget.variant !== 'sparkline') {
      // 에디토리얼: 차분한 기간 막대, 마지막(현재) 막대만 강조
      const hi = Math.max(...vals, 0) || 1;
      const n = vals.length;
      const gap = Math.max(6, bodyW * 0.02);
      const bw = (bodyW - gap * (n - 1)) / n;
      chartEl = (
        <svg width={bodyW} height={chartH} style={{ position: 'absolute', left: 0, bottom: 0 }} aria-hidden>
          {vals.map((v, i) => {
            const h = Math.max(3, (Math.max(0, v) / hi) * (ch - 22));
            const last = i === n - 1;
            return (
              <g key={i}>
                <rect x={i * (bw + gap)} y={ch - h} width={bw} height={h} rx={Math.min(8, bw / 3)} fill={last ? ramp.solid : ramp.soft} />
                {last ? (
                  <text x={i * (bw + gap) + bw / 2} y={ch - h - 8} textAnchor="middle" fontSize={13} fontWeight={650} fill={ramp.ink} style={tabular}>
                    {formatShort(v, d.kind, unit, d.countSuffix)}
                  </text>
                ) : null}
                <text x={i * (bw + gap) + bw / 2} y={chartH - 4} textAnchor="middle" fontSize={12} fill={last ? theme.color.inkSoft : theme.color.muted} fontWeight={last ? 600 : 400}>
                  {d.series[i].label}
                </text>
              </g>
            );
          })}
        </svg>
      );
    } else {
      const xs = scaleLinear().domain([0, vals.length - 1]).range([4, bodyW - 6]);
      const lo = Math.min(...vals);
      const hi = Math.max(...vals);
      const ys = scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([ch - 6, 8]);
      const path = line<number>().x((_, i) => xs(i)).y((v) => ys(v)).curve(curveMonotoneX)(vals) ?? '';
      const fill = density === 'expanded' ? area<number>().x((_, i) => xs(i)).y0(ch).y1((v) => ys(v)).curve(curveMonotoneX)(vals) ?? '' : '';
      const gid = `kpi-g-${widget.id}`;
      chartEl = (
        <svg width={bodyW} height={chartH} style={{ position: 'absolute', left: 0, bottom: 0 }} aria-hidden>
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={ramp.solid} stopOpacity={0.22} />
              <stop offset="1" stopColor={ramp.solid} stopOpacity={0} />
            </linearGradient>
          </defs>
          {fill ? <path d={fill} fill={`url(#${gid})`} /> : null}
          <path d={path} fill="none" stroke={ramp.solid} strokeWidth={2.5} strokeLinecap="round" />
          <circle cx={xs(vals.length - 1)} cy={ys(vals[vals.length - 1])} r={5} fill={theme.color.surface} stroke={ramp.solid} strokeWidth={2.5} />
          {labelH
            ? [0, vals.length - 1].map((i) => (
                <text key={i} x={i === 0 ? 0 : bodyW} y={chartH - 4} textAnchor={i === 0 ? 'start' : 'end'} fontSize={12} fill={theme.color.muted}>
                  {d.series[i].label}
                </text>
              ))
            : null}
        </svg>
      );
    }
  }

  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: chart ? 'flex-start' : 'flex-end', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, color: theme.color.ink, lineHeight: 1, marginTop: chart ? 10 : 0, whiteSpace: 'nowrap', ...tabular }}>
          {f.prefix ? <span style={{ fontSize: numberSize * 0.42, fontWeight: 500, color: theme.color.muted, marginRight: 4 }}>{f.prefix}</span> : null}
          <span style={{ fontSize: numberSize, fontWeight: theme.numberWeight, letterSpacing: '-0.035em' }}>{f.number}</span>
          {f.suffix ? <span style={{ fontSize: numberSize * 0.4, fontWeight: 600, color: theme.color.inkSoft, marginLeft: 2 }}>{f.suffix}</span> : null}
        </div>
        {delta}
      </div>
      {chartEl}
    </WidgetFrame>
  );
}
