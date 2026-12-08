import { useId } from 'react';
import { area, line, curveMonotoneX, curveLinear } from 'd3-shape';
import { scalePoint } from 'd3-scale';
import type { WidgetInstance } from '@/shared-types';
import { formatShort, formatTick, unitLabel } from './format';
import { gridLine, EmptyState, PAD, TITLE_H, WidgetFrame, densityOf, tabular, valueScale, type WidgetRenderProps } from './shared';
import { Callout, GlowPath, Points, RefLine, RefLines, axisWidth, onColor, rangeTicks, refsOf, withRefs } from './chartkit';
import { scaleLinear } from 'd3-scale';

/**
 * 영역·곡선 그래프. 곡선은 monotone 보간만 쓴다 — 데이터 사이에서 실제 값보다 위·아래로 튀지 않는다.
 * Variant마다 그래픽 구조가 다르다:
 *  smooth 부드러운 영역 · linear 직선+점 · luminous 빛나는 곡선+최고점 말풍선+평균선 ·
 *  precision 정밀(값 눈금·세로 기준선·최고/최저) · dotline 점과 선(모든 값) · spark 미니 추이(큰 숫자+최소/최대)
 */
export function AreaWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'area'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const ramp = theme.palette[widget.style.color];
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 8;
  const density = densityOf(width, height);
  const aside = density === 'compact' ? undefined : `단위 ${unitLabel(d.kind, unit, d.countSuffix)}`;
  if (d.series.length < 2) {
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <EmptyState theme={theme} text="데이터 포인트가 2개 이상 필요합니다" />
      </WidgetFrame>
    );
  }
  const v = widget.variant;
  const vals = d.series.map((p) => p.value);
  const fmt = (n: number) => formatShort(n, d.kind, unit, d.countSuffix);
  const last = vals.length - 1;
  const maxI = vals.indexOf(Math.max(...vals));
  const minI = vals.indexOf(Math.min(...vals));
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const gid = `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  // ── spark: 큰 숫자 + 가장자리까지 닿는 추이선 ──
  if (v === 'spark') {
    const change = vals[last - 1] ? ((vals[last] - vals[last - 1]) / Math.abs(vals[last - 1])) * 100 : null;
    const numSize = Math.max(28, Math.min(64, bodyH * 0.28, bodyW / 6));
    const top = numSize + 30;
    const h = bodyH - top;
    const x = scalePoint<number>().domain(vals.map((_, i) => i)).range([4, bodyW - 6]);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const y = (n: number) => top + 10 + (1 - (n - lo) / (hi - lo || 1)) * (h - 22);
    const p = line<number>().x((_, i) => x(i)!).y(y).curve(curveMonotoneX)(vals) ?? '';
    const a = area<number>().x((_, i) => x(i)!).y0(bodyH).y1(y).curve(curveMonotoneX)(vals) ?? '';
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <div style={{ position: 'absolute', left: 0, top: 4, display: 'flex', alignItems: 'baseline', gap: 12, ...tabular }}>
          <span style={{ fontSize: numSize, fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>{fmt(vals[last])}</span>
          {change !== null ? (
            <span style={{ fontSize: 14, fontWeight: 650, color: change >= 0 ? theme.color.positive : theme.color.negative }}>
              {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(1)}% <span style={{ fontWeight: 400, color: theme.color.muted }}>직전 대비</span>
            </span>
          ) : null}
        </div>
        <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, overflow: 'visible', ...tabular }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ramp.solid} stopOpacity={0.22} />
              <stop offset="100%" stopColor={ramp.solid} stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={a} fill={`url(#${gid})`} />
          <path d={p} fill="none" stroke={ramp.solid} strokeWidth={2} strokeLinecap="round" />
          {[minI, maxI].map((i, k) => (
            <g key={k}>
              <circle cx={x(i)} cy={y(vals[i])} r={3.5} fill={theme.color.surface} stroke={ramp.solid} strokeWidth={1.8} />
              <text x={x(i)} y={k ? y(vals[i]) - 9 : y(vals[i]) + 18} textAnchor="middle" fontSize={12} fill={theme.color.muted}>
                {k ? '최고' : '최저'} {fmt(vals[i])}
              </text>
            </g>
          ))}
          <circle cx={x(last)} cy={y(vals[last])} r={5} fill={ramp.solid} stroke={theme.color.surface} strokeWidth={2} />
        </svg>
      </WidgetFrame>
    );
  }

  const bottom = 26;
  const topPad = v === 'luminous' ? 52 : v === 'precision' || v === 'dotline' ? 34 : 18;
  // 선만 그리는 Variant는 데이터 범위 축(라벨로 명시), 영역을 칠하는 Variant는 0 기준 축
  const ranged = v === 'precision' || v === 'dotline';
  const refs = refsOf(widget.style.tune, vals, (n) => formatShort(n, d.kind, unit, d.countSuffix));
  const zeroBased = valueScale(withRefs(vals, refs), [bodyH - bottom, topPad], 4);
  const rt = rangeTicks(withRefs(vals, refs), 4);
  const y = ranged ? scaleLinear().domain(rt.domain).range([bodyH - bottom, topPad]) : zeroBased.scale;
  const ticks = ranged ? rt.ticks : zeroBased.ticks;
  const axisW = density === 'compact' ? 0 : axisWidth(ticks.map((t) => formatTick(t, d.kind, unit, d.countSuffix)));
  const x = scalePoint<number>().domain(vals.map((_, i) => i)).range([axisW + 12, bodyW - 14]);
  const curve = v === 'linear' || v === 'precision' || v === 'dotline' ? curveLinear : curveMonotoneX;
  const base = ranged ? y(y.domain()[0]) : y(Math.max(0, y.domain()[0]));
  const areaPath = area<number>().x((_, i) => x(i)!).y0(base).y1((n) => y(n)).curve(curve)(vals) ?? '';
  const linePath = line<number>().x((_, i) => x(i)!).y((n) => y(n)).curve(curve)(vals) ?? '';
  const every = Math.ceil(vals.length / Math.max(2, Math.floor((bodyW - axisW) / 64)));
  const xLabels = d.series.map((p, i) =>
    i % every === 0 || i === last ? (
      <text key={`x${i}`} x={x(i)} y={bodyH - 4} textAnchor="middle" fontSize={12.5} fill={i === last ? theme.color.ink : theme.color.muted} fontWeight={i === last ? 600 : 400}>
        {p.label}
      </text>
    ) : null,
  );
  const yAxis = axisW
    ? ticks.map((t) => (
        <g key={`t${t}`}>
          <line x1={axisW} x2={bodyW} y1={y(t)} y2={y(t)} {...(gridLine(theme, t === 0) ?? { stroke: 'transparent' })} />
          <text x={axisW - 10} y={y(t) + 4} textAnchor="end" fontSize={12.5} fill={theme.color.muted}>
            {formatTick(t, d.kind, unit, d.countSuffix)}
          </text>
        </g>
      ))
    : null;

  // ── luminous: 그라데이션 선 + 발광 + 깊은 영역 + 최고점 말풍선 + 평균 기준선 ──
  if (v === 'luminous') {
    const callI = maxI;
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, overflow: 'visible', ...tabular }}>
          <defs>
            <linearGradient id={`${gid}-f`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ramp.solid} stopOpacity={0.34} />
              <stop offset="60%" stopColor={ramp.solid} stopOpacity={0.08} />
              <stop offset="100%" stopColor={ramp.solid} stopOpacity={0} />
            </linearGradient>
            <linearGradient id={`${gid}-s`} gradientUnits="userSpaceOnUse" x1={axisW} y1="0" x2={bodyW} y2="0">
              <stop offset="0%" stopColor={ramp.solid} stopOpacity={0.35} />
              <stop offset="100%" stopColor={ramp.solid} stopOpacity={1} />
            </linearGradient>
          </defs>
          {yAxis}
          <path d={areaPath} fill={`url(#${gid}-f)`} />
          <RefLine x1={axisW || 0} x2={bodyW} y={y(avg)} label={`평균 ${fmt(avg)}`} theme={theme} />
          <path d={linePath} fill="none" stroke={ramp.solid} strokeWidth={theme.chart.stroke * 5} strokeOpacity={0.09} strokeLinecap="round" />
          <path d={linePath} fill="none" stroke={ramp.solid} strokeWidth={theme.chart.stroke * 2.4} strokeOpacity={0.16} strokeLinecap="round" />
          <path d={linePath} fill="none" stroke={`url(#${gid}-s)`} strokeWidth={theme.chart.stroke + 0.8} strokeLinecap="round" />
          <line x1={x(callI)} x2={x(callI)} y1={y(vals[callI])} y2={base} stroke={ramp.solid} strokeOpacity={0.35} strokeDasharray="2 4" />
          <circle cx={x(callI)} cy={y(vals[callI])} r={11} fill={ramp.solid} opacity={0.18} />
          <circle cx={x(callI)} cy={y(vals[callI])} r={5.5} fill={theme.color.surface} stroke={ramp.solid} strokeWidth={2.5} />
          <Callout x={x(callI)!} y={y(vals[callI]) - 4} text={`${d.series[callI].label} ${fmt(vals[callI])}`} fill={ramp.solid} ink={onColor(ramp.solid)} minX={axisW} maxX={bodyW} />
          {callI !== last ? <circle cx={x(last)} cy={y(vals[last])} r={4.5} fill={ramp.solid} /> : null}
          {xLabels}
          <RefLines refs={refs} y={(n) => y(n)} x1={axisW} x2={bodyW} theme={theme} />
        </svg>
      </WidgetFrame>
    );
  }

  // ── precision: 얇은 선, 지점마다 세로 기준선과 값, 최고·최저 표시 ──
  if (v === 'precision' || v === 'dotline') {
    const room = (bodyW - axisW) / vals.length;
    const showAll = room >= 46;
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, overflow: 'visible', ...tabular }}>
          {yAxis}
          {v === 'precision'
            ? vals.map((n, i) => <line key={`d${i}`} x1={x(i)} x2={x(i)} y1={y(n)} y2={base} stroke={theme.color.hairline} strokeWidth={1} />)
            : null}

          <path d={linePath} fill="none" stroke={v === 'precision' ? theme.color.ink : ramp.solid} strokeWidth={v === 'precision' ? 1.5 : 2} strokeLinejoin="round" />
          {vals.map((n, i) => {
            const key = i === maxI || i === minI || i === last;
            const r = v === 'dotline' ? (key ? 6.5 : 4.5) : key ? 4 : 2.5;
            return (
              <g key={`p${i}`}>
                <circle cx={x(i)} cy={y(n)} r={r} fill={v === 'dotline' ? (key ? ramp.solid : theme.color.surface) : key ? ramp.solid : theme.color.ink} stroke={v === 'dotline' ? ramp.solid : 'none'} strokeWidth={2} />
                {showAll || key ? (
                  <text x={x(i)} y={y(n) - (v === 'dotline' ? 14 : 10)} textAnchor="middle" fontSize={key ? 13 : 12} fontWeight={key ? 700 : 500} fill={key ? (i === minI && i !== maxI ? theme.color.negative : ramp.ink) : theme.color.inkSoft}>
                    {fmt(n)}
                  </text>
                ) : null}
              </g>
            );
          })}
          {v === 'precision' && density !== 'compact' ? (
            <text x={bodyW} y={topPad - 4} textAnchor="end" fontSize={12} fill={theme.color.muted}>
              최고 {d.series[maxI].label} · 최저 {d.series[minI].label}
            </text>
          ) : null}
          {xLabels}
          <RefLines refs={refs} y={(n) => y(n)} x1={axisW} x2={bodyW} theme={theme} />
        </svg>
      </WidgetFrame>
    );
  }

  // ── smooth / linear (기본) ──
  const smooth = v !== 'linear';
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={aside}>
      <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, overflow: 'visible', ...tabular }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ramp.solid} stopOpacity={smooth ? 0.28 : 0.16} />
            <stop offset="100%" stopColor={ramp.solid} stopOpacity={smooth ? 0.02 : 0.16} />
          </linearGradient>
        </defs>
        {yAxis}
        {theme.chart.area === 'none' ? null : <path d={areaPath} fill={theme.chart.area === 'flat' ? ramp.soft : `url(#${gid})`} />}
        <GlowPath d={linePath} color={ramp.solid} stroke={theme.chart.stroke} glow={theme.chart.glow} />
        {!smooth && vals.map((n, i) => <circle key={i} cx={x(i)} cy={y(n)} r={3.5} fill={theme.color.surface} stroke={ramp.solid} strokeWidth={2} />)}
        {xLabels}
        {maxI !== last && !smooth ? (
          <text x={x(maxI)} y={y(vals[maxI]) - 12} textAnchor="middle" fontSize={12.5} fill={theme.color.inkSoft}>
            {fmt(vals[maxI])}
          </text>
        ) : null}
        <circle cx={x(last)} cy={y(vals[last])} r={5.5} fill={ramp.solid} stroke={theme.color.surface} strokeWidth={2.5} />
        <text x={x(last)! - 8} y={y(vals[last]) - 16} textAnchor="end" fontSize={15} fontWeight={650} fill={ramp.ink}>
          {fmt(vals[last])}
        </text>
        <RefLines refs={refs} y={(n) => y(n)} x1={axisW} x2={bodyW} theme={theme} />
        <Points kind={widget.style.tune?.point} xs={vals.map((_, i) => x(i)!)} ys={vals.map((n) => y(n))} values={vals} color={ramp.solid} theme={theme} size={widget.style.tune?.pointSize} fmt={(n) => formatShort(n, d.kind, unit, d.countSuffix)} />
      </svg>
    </WidgetFrame>
  );
}
