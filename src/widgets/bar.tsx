import { OpticalBars } from './dimensional';
import { scaleBand } from 'd3-scale';
import type { WidgetInstance } from '@/shared-types';
import { formatShort, formatTick, unitLabel } from './format';
import { Callout, RefLine, RefLines, axisWidth, onColor, refsOf, withRefs } from './chartkit';
import { gridLine, barRadius, EmptyState, PAD, TITLE_H, WidgetFrame, densityOf, tabular, valueScale, type WidgetRenderProps } from './shared';

export function BarWidget(props: WidgetRenderProps<WidgetInstance<'bar'>>) {
  if (props.widget.variant === 'optical') return <OpticalBars {...props} />;
  return <BarBase {...props} />;
}

function BarBase({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'bar'>>) {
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

  // ── ranking: 값 순서로 정렬한 순위, 순위 번호·비중(%) 표시. 막대 길이는 0 기준 그대로 ──
  if (widget.variant === 'ranking') {
    const order = d.series.map((p, i) => ({ p, i })).sort((a, b) => b.p.value - a.p.value);
    const total = vals.reduce((a, b) => a + Math.max(0, b), 0);
    const hi = Math.max(0, ...vals) || 1;
    const lo = Math.min(0, ...vals);
    const rowH = Math.max(28, Math.min(52, bodyH / order.length));
    const fits = Math.max(1, Math.floor(bodyH / rowH));
    const shown = order.slice(0, fits);
    const numW = 30;
    const labelW = Math.min(120, bodyW * 0.26);
    const valueW = bodyW < 420 ? 70 : 118;
    const trackX = numW + labelW;
    const trackW = Math.max(40, bodyW - trackX - valueW);
    const sx = (n: number) => trackX + ((n - lo) / (hi - lo)) * trackW;
    const bh = Math.min(16, rowH * 0.38);
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={order.length > shown.length ? `상위 ${shown.length}개` : aside}>
        <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 6, ...tabular }}>
          {shown.map(({ p }, k) => {
            const cy = k * rowH + rowH / 2;
            const top1 = k === 0;
            return (
              <g key={k}>
                <circle cx={11} cy={cy} r={11} fill={top1 ? ramp.solid : theme.color.track} />
                <text x={11} y={cy + 4.5} textAnchor="middle" fontSize={12.5} fontWeight={700} fill={top1 ? onColor(ramp.solid) : theme.color.inkSoft}>
                  {k + 1}
                </text>
                <text x={numW} y={cy + 5} fontSize={14} fontWeight={top1 ? 650 : 500} fill={theme.color.ink}>
                  {p.label.length > 9 ? `${p.label.slice(0, 8)}…` : p.label}
                </text>
                <rect x={trackX} y={cy - bh / 2} width={trackW} height={bh} rx={bh / 2} fill={theme.color.track} />
                <rect x={Math.min(sx(0), sx(p.value))} y={cy - bh / 2} width={Math.max(2, Math.abs(sx(p.value) - sx(0)))} height={bh} rx={bh / 2} fill={ramp.solid} opacity={top1 ? 1 : Math.max(0.28, 0.7 - k * 0.08)} />
                <text x={bodyW} y={cy + 5} textAnchor="end" fontSize={14} fontWeight={top1 ? 700 : 550} fill={top1 ? ramp.ink : theme.color.inkSoft}>
                  {label(p.value)}
                  {bodyW >= 420 && total > 0 ? <tspan fontSize={12} fontWeight={500} fill={theme.color.muted}>{`  ${((Math.max(0, p.value) / total) * 100).toFixed(1)}%`}</tspan> : null}
                </text>
              </g>
            );
          })}
        </svg>
      </WidgetFrame>
    );
  }

  // ── dotbar: 점 하나 = 일정 단위. 마지막 점은 남은 값만큼 면적이 줄어든다 (음수가 있으면 세로 막대로) ──
  if (widget.variant === 'dotbar' && vals.every((n) => n >= 0)) {
    const maxV = Math.max(...vals) || 1;
    const raw = maxV / 10;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const unitV = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((u) => u >= raw) ?? raw;
    const bottom = 26;
    const legendH = 20;
    const plotH = bodyH - bottom - legendH;
    const n = d.series.length;
    const colW = bodyW / n;
    const maxDots = Math.ceil(maxV / unitV);
    const r = Math.max(2.5, Math.min(colW * 0.32, (plotH / maxDots) * 0.42, 11));
    const step = Math.min(r * 2.4, plotH / maxDots);
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, ...tabular }}>
          {d.series.map((p, i) => {
            const cx = i * colW + colW / 2;
            const units = p.value / unitV;
            const full = Math.floor(units);
            const frac = units - full;
            const c = i === last ? ramp.solid : ramp.soft;
            return (
              <g key={i}>
                {Array.from({ length: full }, (_, k) => (
                  <circle key={k} cx={cx} cy={legendH + plotH - k * step - r} r={r} fill={c} />
                ))}
                {frac > 0.01 ? <circle cx={cx} cy={legendH + plotH - full * step - r} r={r * Math.sqrt(frac)} fill={c} /> : null}
                {i === last || n <= 8 ? (
                  <text x={cx} y={legendH + plotH - Math.ceil(units) * step - 8} textAnchor="middle" fontSize={12.5} fontWeight={i === last ? 700 : 500} fill={i === last ? ramp.ink : theme.color.inkSoft}>
                    {label(p.value)}
                  </text>
                ) : null}
                <text x={cx} y={bodyH - 4} textAnchor="middle" fontSize={12.5} fill={i === last ? theme.color.ink : theme.color.muted} fontWeight={i === last ? 600 : 400}>
                  {p.label}
                </text>
              </g>
            );
          })}
          <g>
            <circle cx={6} cy={8} r={5} fill={ramp.soft} />
            <text x={16} y={12.5} fontSize={12} fill={theme.color.muted}>
              = {label(unitV)} · 마지막 점은 나머지 비율
            </text>
          </g>
        </svg>
      </WidgetFrame>
    );
  }

  // ── highlight (Floating Bar): 모든 막대는 옅게, 최고값과 최신값만 강조 + 평균 기준선 ──
  if (widget.variant === 'highlight') {
    const bottom = 26;
    const top = 48;
    const xb = scaleBand<number>().domain(vals.map((_, i) => i)).range([0, bodyW]).paddingInner(0.28);
    const { scale: y } = valueScale(vals, [bodyH - bottom, top], 4);
    const zero = y(0);
    const bw = xb.bandwidth();
    const maxI = vals.indexOf(Math.max(...vals));
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, overflow: 'visible', ...tabular }}>
          <line x1={0} x2={bodyW} y1={zero} y2={zero} stroke={theme.color.hairline} />
          {d.series.map((p, i) => {
            const v = p.value;
            const y0 = Math.min(zero, y(v));
            const h = Math.max(Math.abs(y(v) - zero), 2);
            const key = i === maxI || i === last;
            return (
              <g key={i}>
                <rect x={xb(i)} y={y0} width={bw} height={h} rx={Math.min(bw / 2, 14, h / 2)} fill={key ? ramp.solid : theme.color.track} opacity={key && i !== maxI ? 0.75 : 1} />
                <text x={xb(i)! + bw / 2} y={bodyH - 4} textAnchor="middle" fontSize={12.5} fill={key ? theme.color.ink : theme.color.muted} fontWeight={key ? 600 : 400}>
                  {p.label}
                </text>
              </g>
            );
          })}
          <RefLine x1={0} x2={bodyW} y={y(avg)} label={`평균 ${label(avg)}`} theme={theme} />
          <Callout x={xb(maxI)! + bw / 2} y={y(vals[maxI]) - 2} text={label(vals[maxI])} fill={ramp.solid} ink={onColor(ramp.solid)} size={13} minX={0} maxX={bodyW} />
          {last !== maxI ? (
            <text x={xb(last)! + bw / 2} y={y(vals[last]) - 10} textAnchor="middle" fontSize={13} fontWeight={700} fill={ramp.ink}>
              {label(vals[last])}
            </text>
          ) : null}
        </svg>
      </WidgetFrame>
    );
  }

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
            <line key={t} x1={x(t)} x2={x(t)} y1={0} y2={bodyH} {...(gridLine(theme, t === 0) ?? { stroke: 'transparent' })} />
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
                <rect x={x0} y={by} width={Math.max(w, 1)} height={bh} rx={barRadius(theme, bh)} fill={fill(i)} />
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

  // 세로 계열: vertical(축 있는 기본) · pill(둥근 막대 + 바탕 트랙) · segmented(분절 블록)
  // compact 크기에서는 축과 중간 값 라벨을 숨기고 마지막 값만 표시한다
  const density = densityOf(width, height);
  const plain = widget.variant !== 'vertical' || density === 'compact';
  const valueGap = widget.variant === 'lollipop' ? 14 : 8;
  const bottom = 26;
  const top = 22;
  const refs = refsOf(widget.style.tune, vals, (n) => formatShort(n, d.kind, unit, d.countSuffix));
  const axisW = plain ? 0 : axisWidth(valueScale(withRefs(vals, refs), [bodyH - bottom, top], 4).ticks.map((t) => formatTick(t, d.kind, unit, d.countSuffix)));
  const gapTune = widget.style.tune?.barGap;
  const xb = scaleBand<number>()
    .domain(vals.map((_, i) => i))
    .range([axisW + (plain ? 0 : 6), bodyW])
    .paddingInner(gapTune !== undefined ? Math.max(0.02, Math.min(0.8, gapTune)) : widget.variant === 'pill' ? 0.42 : widget.variant === 'segmented' ? 0.3 : 0.36)
    .paddingOuter(plain ? 0 : 0.12);
  const { scale: y, ticks } = valueScale(withRefs(vals, refs), [bodyH - bottom, top], 4);
  const zero = y(0);
  const bw = xb.bandwidth();
  const showValue = (i: number) => (widget.variant === 'minimal' ? i === last || i === 0 : density !== 'compact' || i === last);
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={density === 'compact' ? undefined : aside}>
      <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, ...tabular }}>
        {widget.variant === 'minimal' ? <line x1={0} x2={bodyW} y1={zero} y2={zero} stroke={theme.color.inkSoft} strokeWidth={1} /> : null}
        {plain
          ? null
          : ticks.map((t) => (
              <g key={t}>
                <line x1={axisW} x2={bodyW} y1={y(t)} y2={y(t)} {...(gridLine(theme, t === 0) ?? { stroke: 'transparent' })} />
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
          let bar: React.ReactNode;
          if (widget.variant === 'pill') {
            bar = (
              <>
                <rect x={bx} y={top} width={bw} height={zero - top} rx={bw / 2} fill={theme.color.track} />
                <rect x={bx} y={y0} width={bw} height={Math.max(h, bw)} rx={bw / 2} fill={i === last ? ramp.solid : ramp.soft} />
              </>
            );
          } else if (widget.variant === 'lollipop') {
            // 롤리팝: 가는 막대 끝의 점 = 값. 길이는 그대로 0 기준
            const cx = bx + bw / 2;
            const rr = Math.min(bw / 2, 9);
            bar = (
              <>
                <line x1={cx} x2={cx} y1={zero} y2={y(v)} stroke={i === last ? ramp.solid : theme.color.muted} strokeWidth={2} opacity={i === last ? 1 : 0.6} />
                <circle cx={cx} cy={y(v)} r={rr} fill={i === last ? ramp.solid : theme.color.surface} stroke={i === last ? ramp.solid : theme.color.muted} strokeWidth={2} />
              </>
            );
          } else if (widget.variant === 'minimal') {
            // 미니멀: 가는 막대와 바닥선만. 길이는 그대로 값에 비례
            const tw = Math.max(3, bw * 0.28);
            bar = <rect x={bx + (bw - tw) / 2} y={y0} width={tw} height={Math.max(h, 1)} rx={theme.chart.barEnd === 'square' ? 0 : tw / 2} fill={i === last ? ramp.solid : theme.color.muted} opacity={i === last ? 1 : 0.55} />;
          } else if (widget.variant === 'segmented') {
            // 분절: 칸 수는 값에 비례하고, 맨 위 칸은 남은 높이만큼만 그려 전체 높이 = 실제 값
            const seg = Math.max(6, Math.min(14, (zero - top) / 14));
            const g = 3;
            const unitH = seg + g;
            const full = Math.floor((h + g) / unitH);
            const rest = h + g - full * unitH - g;
            const dir = v >= 0 ? -1 : 1;
            const n = full + (rest > 0.5 ? 1 : 0);
            bar = Array.from({ length: n }, (_, k) => {
              const hh = k < full ? seg : rest;
              const yy = dir < 0 ? zero - k * unitH - hh : zero + k * unitH;
              return <rect key={k} x={bx} y={yy} width={bw} height={hh} rx={Math.min(3, hh / 3)} fill={i === last ? ramp.solid : ramp.soft} opacity={i === last ? 1 : 0.55 + 0.45 * (k / Math.max(1, n))} />;
            });
          } else {
            bar = <rect x={bx} y={y0} width={bw} height={Math.max(h, 1)} rx={Math.min(barRadius(theme, bw), Math.max(h, 1) / 2)} fill={fill(i)} />;
          }
          return (
            <g key={i}>
              {bar}
              {showValue(i) ? (
                <text x={bx + bw / 2} y={v >= 0 ? y(v) - valueGap : y(v) + 16} textAnchor="middle" fontSize={13} fontWeight={i === last ? 650 : 500} fill={i === last ? ramp.ink : theme.color.inkSoft}>
                  {label(v)}
                </text>
              ) : null}
              <text x={bx + bw / 2} y={bodyH - 4} textAnchor="middle" fontSize={12.5} fill={i === last ? theme.color.ink : theme.color.muted} fontWeight={i === last ? 600 : 400}>
                {p.label}
              </text>
            </g>
          );
        })}
        <RefLines refs={refs} y={(n) => y(n)} x1={axisW} x2={bodyW} theme={theme} />
      </svg>
    </WidgetFrame>
  );
}
