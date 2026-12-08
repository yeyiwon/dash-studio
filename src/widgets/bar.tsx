import { scaleBand } from 'd3-scale';
import type { WidgetInstance } from '@/shared-types';
import { formatShort, formatTick, unitLabel } from './format';
import { gridLine, barRadius, EmptyState, PAD, TITLE_H, WidgetFrame, densityOf, tabular, valueScale, type WidgetRenderProps } from './shared';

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
  const axisW = plain ? 0 : 52;
  const bottom = 26;
  const top = 22;
  const xb = scaleBand<number>()
    .domain(vals.map((_, i) => i))
    .range([axisW + (plain ? 0 : 6), bodyW])
    .paddingInner(widget.variant === 'pill' ? 0.42 : widget.variant === 'segmented' ? 0.3 : 0.36)
    .paddingOuter(plain ? 0 : 0.12);
  const { scale: y, ticks } = valueScale(vals, [bodyH - bottom, top], 4);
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
            const seg = Math.max(6, Math.min(14, (zero - top) / 14));
            const g = 3;
            const n = Math.max(1, Math.round(h / (seg + g)));
            bar = Array.from({ length: n }, (_, k) => (
              <rect key={k} x={bx} y={zero - (k + 1) * (seg + g) + g} width={bw} height={seg} rx={Math.min(3, seg / 3)} fill={i === last ? ramp.solid : ramp.soft} opacity={i === last ? 1 : 0.55 + 0.45 * (k / n)} />
            ));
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
      </svg>
    </WidgetFrame>
  );
}
