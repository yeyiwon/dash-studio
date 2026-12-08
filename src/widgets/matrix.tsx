// 숫자 표(MatrixData)를 쓰는 차트: 선 그래프 · 누적/비교 막대 · 히트맵
import { useId } from 'react';
import { area as areaShape, line, curveMonotoneX, curveLinear, curveStepAfter } from 'd3-shape';
import { scaleBand, scalePoint } from 'd3-scale';
import type { MatrixData, WidgetInstance } from '@/shared-types';
import type { DashboardTheme } from '@/theme-engine';
import { formatShort, formatTick, unitLabel } from './format';
import { Callout, GlowPath, Points, RefLines, axisWidth, onColor, refsOf, withRefs } from './chartkit';
import { gridLine, barRadius, EmptyState, PAD, TITLE_H, WidgetFrame, densityOf, tabular, valueScale, type WidgetRenderProps } from './shared';

/** 계열 색: 위젯 기본 색을 첫 계열로, 나머지는 테마의 범주형 색 */
function seriesColors(theme: DashboardTheme, base: string, n: number) {
  const rest = theme.categorical.filter((c) => c.toLowerCase() !== base.toLowerCase());
  return [base, ...rest].slice(0, Math.max(1, n)).concat(Array.from({ length: Math.max(0, n - 1 - rest.length) }, () => theme.color.muted));
}

function valid(d: MatrixData) {
  return d.columns.length > 0 && d.rows.length > 0 && d.rows.every((r) => r.values.length === d.columns.length);
}

function Legend({ names, colors, theme }: { names: string[]; colors: string[]; theme: DashboardTheme }) {
  return (
    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13, color: theme.color.inkSoft }}>
      {names.map((n, i) => (
        <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
          <i style={{ width: 10, height: 10, borderRadius: 3, background: colors[i] }} />
          {n}
        </span>
      ))}
    </div>
  );
}

// ── 선 그래프: 여러 계열 비교. compact에서는 범례·축 생략 ──
export function LineWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'line'>>) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const density = densityOf(width, height);
  const aside = density === 'compact' ? undefined : `단위 ${unitLabel(d.kind, unit, d.countSuffix)}`;
  if (!valid(d) || d.columns.length < 2) {
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <EmptyState theme={theme} text="열 2개, 계열 1개 이상이 필요합니다" />
      </WidgetFrame>
    );
  }
  const colors = seriesColors(theme, theme.palette[widget.style.color].solid, d.rows.length);
  const bodyW = width - PAD * 2;
  const legendH = density === 'compact' || d.rows.length < 2 ? 0 : 26;
  const bodyH = height - PAD * 2 - TITLE_H - 8 - legendH;
  const refs = refsOf(widget.style.tune, d.rows[0].values, (v) => formatShort(v, d.kind, unit, d.countSuffix), d.rows[1]?.values[d.rows[1].values.length - 1]);
  const all = withRefs(d.rows.flatMap((r) => r.values), refs);
  const bottom = 24;
  const { scale: y, ticks } = valueScale(all, [bodyH - bottom, 16], 4);
  const axisW = density === 'compact' ? 0 : axisWidth(ticks.map((t) => formatTick(t, d.kind, unit, d.countSuffix)));
  const x = scalePoint<number>().domain(d.columns.map((_, i) => i)).range([axisW + 10, bodyW - 12]);
  const curve = widget.variant === 'step' ? curveStepAfter : widget.variant === 'linear' || widget.variant === 'dot' ? curveLinear : curveMonotoneX;
  const base = y(Math.max(0, y.domain()[0]));
  const last = d.columns.length - 1;
  const every = Math.ceil(d.columns.length / Math.max(2, Math.floor((bodyW - axisW) / 64)));
  // ── dual: 주 계열은 발광 곡선+영역+최고점 말풍선, 비교 계열은 점선. 두 선 사이 차이를 옅게 칠한다 ──
  // ── layered: 계열마다 0부터 겹친 그라데이션 영역 (누적 아님 — 높이는 각 값 그대로) ──
  if (widget.variant === 'dual' || widget.variant === 'layered') {
    const gid = `lg${uid}`;
    const p0 = d.rows[0].values;
    const maxI = p0.indexOf(Math.max(...p0));
    const mk = (vals: number[]) => line<number>().x((_, i) => x(i)!).y((v) => y(v)).curve(curveMonotoneX)(vals) ?? '';
    const ar = (vals: number[]) => areaShape<number>().x((_, i) => x(i)!).y0(base).y1((v) => y(v)).curve(curveMonotoneX)(vals) ?? '';
    const band = d.rows[1] ? areaShape<number>().x((_, i) => x(i)!).y0((_, i) => y(d.rows[1].values[i])).y1((v) => y(v)).curve(curveMonotoneX)(p0) ?? '' : '';
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        {legendH ? (
          <div style={{ position: 'absolute', left: 0, right: 0, top: 6 }}>
            <Legend names={d.rows.map((r) => r.label)} colors={colors} theme={theme} />
          </div>
        ) : null}
        <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8 + legendH, overflow: 'visible', ...tabular }}>
          <defs>
            {d.rows.map((_, k) => (
              <linearGradient key={k} id={`${gid}-${k}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colors[k]} stopOpacity={widget.variant === 'layered' ? 0.42 : 0.3} />
                <stop offset="100%" stopColor={colors[k]} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          {axisW
            ? ticks.map((t) => (
                <g key={t}>
                  <line x1={axisW} x2={bodyW} y1={y(t)} y2={y(t)} {...(gridLine(theme, t === 0) ?? { stroke: 'transparent' })} />
                  <text x={axisW - 10} y={y(t) + 4} textAnchor="end" fontSize={12.5} fill={theme.color.muted}>
                    {formatTick(t, d.kind, unit, d.countSuffix)}
                  </text>
                </g>
              ))
            : null}
          {widget.variant === 'layered'
            ? [...d.rows].map((r, k) => ({ r, k })).reverse().map(({ r, k }) => (
                <g key={k}>
                  <path d={ar(r.values)} fill={`url(#${gid}-${k})`} />
                  <path d={mk(r.values)} fill="none" stroke={colors[k]} strokeWidth={k === 0 ? 2.5 : 1.8} strokeLinecap="round" />
                </g>
              ))
            : (
                <>
                  <path d={ar(p0)} fill={`url(#${gid}-0)`} />
                  {band ? <path d={band} fill={colors[0]} opacity={0.08} /> : null}
                  {d.rows.slice(1).map((r, k) => (
                    <path key={k} d={mk(r.values)} fill="none" stroke={colors[k + 1]} strokeWidth={2} strokeDasharray="1 6" strokeLinecap="round" />
                  ))}
                  <GlowPath d={mk(p0)} color={colors[0]} stroke={theme.chart.stroke + 0.5} />
                  <circle cx={x(maxI)} cy={y(p0[maxI])} r={10} fill={colors[0]} opacity={0.18} />
                  <circle cx={x(maxI)} cy={y(p0[maxI])} r={5} fill={theme.color.surface} stroke={colors[0]} strokeWidth={2.5} />
                  {density !== 'compact' ? <Callout x={x(maxI)!} y={y(p0[maxI]) - 4} text={formatShort(p0[maxI], d.kind, unit, d.countSuffix)} fill={colors[0]} ink={onColor(colors[0])} size={13} minX={axisW} maxX={bodyW} /> : null}
                </>
              )}
          {d.rows.map((r, k) => (
            <circle key={`e${k}`} cx={x(last)} cy={y(r.values[last])} r={4} fill={colors[k]} stroke={theme.color.surface} strokeWidth={2} />
          ))}
          <RefLines refs={refs} y={(v) => y(v)} x1={axisW} x2={bodyW} theme={theme} />
          {widget.variant === 'layered' && density !== 'compact'
            ? (() => {
                // 끝 값 라벨: 위에서부터 정렬해 서로 겹치지 않게 최소 간격을 둔다
                const ls = d.rows.map((r, k) => ({ k, y: y(r.values[last]) - 10, v: r.values[last] })).sort((a, b) => a.y - b.y);
                for (let i = 1; i < ls.length; i++) ls[i].y = Math.max(ls[i].y, ls[i - 1].y + 15);
                return ls.map((l) => (
                  <text key={`l${l.k}`} x={x(last)! - 8} y={l.y} textAnchor="end" fontSize={12.5} fontWeight={700} fill={colors[l.k]}>
                    {formatShort(l.v, d.kind, unit, d.countSuffix)}
                  </text>
                ));
              })()
            : null}
          {d.columns.map((c, i) =>
            i % every === 0 || i === last ? (
              <text key={i} x={x(i)} y={bodyH - 4} textAnchor="middle" fontSize={12.5} fill={i === last ? theme.color.ink : theme.color.muted} fontWeight={i === last ? 600 : 400}>
                {c}
              </text>
            ) : null,
          )}
        </svg>
      </WidgetFrame>
    );
  }

  const tune = widget.style.tune;
  const fmtV = (v: number) => formatShort(v, d.kind, unit, d.countSuffix);
  const sw = tune?.stroke ?? theme.chart.stroke + 0.5;
  const gid = `ls${uid}`;
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={aside}>
      {legendH ? (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 6 }}>
          <Legend names={d.rows.map((r) => r.label)} colors={colors} theme={theme} />
        </div>
      ) : null}
      <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8 + legendH, overflow: 'visible', ...tabular }}>
        {widget.variant === 'gradient' ? (
          <defs>
            {d.rows.map((_, k) => (
              <linearGradient key={k} id={`${gid}-${k}`} x1={axisW} x2={bodyW} y1="0" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor={colors[k]} stopOpacity={0.18} />
                <stop offset="70%" stopColor={colors[k]} stopOpacity={0.75} />
                <stop offset="100%" stopColor={colors[k]} stopOpacity={1} />
              </linearGradient>
            ))}
          </defs>
        ) : null}
        {axisW
          ? ticks.map((t) => (
              <g key={t}>
                <line x1={axisW} x2={bodyW} y1={y(t)} y2={y(t)} {...(gridLine(theme, t === 0) ?? { stroke: 'transparent' })} />
                <text x={axisW - 10} y={y(t) + 4} textAnchor="end" fontSize={12.5} fill={theme.color.muted}>
                  {formatTick(t, d.kind, unit, d.countSuffix)}
                </text>
              </g>
            ))
          : null}
        {d.rows.map((r, k) => {
          const path = line<number>().x((_, i) => x(i)!).y((v) => y(v)).curve(curve)(r.values) ?? '';
          if (widget.variant === 'dot') {
            // 점: 선 없이 값마다 점, 마지막 값만 크게
            return (
              <g key={k}>
                {r.values.map((v, i) => (
                  <circle key={i} cx={x(i)} cy={y(v)} r={i === last ? 6 : Math.max(3, theme.chart.stroke + 1)} fill={colors[k]} opacity={i === last ? 1 : 0.75} />
                ))}
              </g>
            );
          }
          const fillPath = widget.variant === 'area' ? (areaShape<number>().x((_, i) => x(i)!).y0(base).y1((v) => y(v)).curve(curve)(r.values) ?? '') : '';
          return (
            <g key={k}>
              {fillPath ? <path d={fillPath} fill={colors[k]} opacity={d.rows.length > 1 ? 0.14 : 0.2} /> : null}
              {theme.chart.glow ? <path d={path} fill="none" stroke={colors[k]} strokeWidth={theme.chart.stroke * 4} strokeOpacity={0.14} strokeLinecap="round" /> : null}
              <path d={path} fill="none" stroke={widget.variant === 'gradient' ? `url(#${gid}-${k})` : colors[k]} strokeWidth={widget.variant === 'gradient' ? sw + 1.5 : k === 0 ? sw : Math.max(1, sw - 0.75)} strokeDasharray={widget.variant === 'dashed' && k > 0 ? '6 6' : undefined} strokeLinecap="round" />
              {widget.variant === 'linear' && (!tune?.point || tune.point === 'auto') ? r.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={tune?.pointSize ?? 3.5} fill={theme.color.surface} stroke={colors[k]} strokeWidth={2} />) : null}
              <Points kind={tune?.point} xs={r.values.map((_, i) => x(i)!)} ys={r.values.map((v) => y(v))} values={r.values} color={colors[k]} theme={theme} size={tune?.pointSize} fmt={fmtV} />
              <circle cx={x(last)} cy={y(r.values[last])} r={5} fill={theme.color.surface} stroke={colors[k]} strokeWidth={2.5} />
              {density !== 'compact' ? (
                <text x={x(last)! - 8} y={y(r.values[last]) - 10} textAnchor="end" fontSize={12.5} fontWeight={650} fill={colors[k]}>
                  {formatShort(r.values[last], d.kind, unit, d.countSuffix)}
                </text>
              ) : null}
            </g>
          );
        })}
        <RefLines refs={refs} y={(v) => y(v)} x1={axisW} x2={bodyW} theme={theme} />
        {d.columns.map((c, i) =>
          i % every === 0 || i === last ? (
            <text key={i} x={x(i)} y={bodyH - 4} textAnchor="middle" fontSize={12.5} fill={i === last ? theme.color.ink : theme.color.muted} fontWeight={i === last ? 600 : 400}>
              {c}
            </text>
          ) : null,
        )}
      </svg>
    </WidgetFrame>
  );
}

// ── 누적 막대(stacked) / 비교 막대(grouped) ──
export function StackedWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'stacked'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const density = densityOf(width, height);
  const aside = density === 'compact' ? undefined : `단위 ${unitLabel(d.kind, unit, d.countSuffix)}`;
  if (!valid(d)) {
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <EmptyState theme={theme} text="데이터가 없습니다" />
      </WidgetFrame>
    );
  }
  const colors = seriesColors(theme, theme.palette[widget.style.color].solid, d.rows.length);
  const bodyW = width - PAD * 2;
  const legendH = density === 'compact' ? 0 : 26;
  const bodyH = height - PAD * 2 - TITLE_H - 8 - legendH;
  const grouped = widget.variant === 'grouped';
  const totals = d.columns.map((_, i) => d.rows.reduce((a, r) => a + Math.max(0, r.values[i]), 0));
  const vals = grouped ? d.rows.flatMap((r) => r.values) : totals;
  const axisW = density === 'compact' ? 0 : 52;
  const bottom = 24;
  const { scale: y, ticks } = valueScale(vals, [bodyH - bottom, 20], 4);
  const xb = scaleBand<number>().domain(d.columns.map((_, i) => i)).range([axisW + 6, bodyW]).paddingInner(grouped ? 0.28 : 0.38).paddingOuter(0.08);
  const inner = scaleBand<number>().domain(d.rows.map((_, k) => k)).range([0, xb.bandwidth()]).paddingInner(0.12);
  const zero = y(0);
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={aside}>
      {legendH ? (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 6 }}>
          <Legend names={d.rows.map((r) => r.label)} colors={colors} theme={theme} />
        </div>
      ) : null}
      <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8 + legendH, ...tabular }}>
        {axisW
          ? ticks.map((t) => (
              <g key={t}>
                <line x1={axisW} x2={bodyW} y1={y(t)} y2={y(t)} {...(gridLine(theme, t === 0) ?? { stroke: 'transparent' })} />
                <text x={axisW - 10} y={y(t) + 4} textAnchor="end" fontSize={12.5} fill={theme.color.muted}>
                  {formatTick(t, d.kind, unit, d.countSuffix)}
                </text>
              </g>
            ))
          : null}
        {d.columns.map((c, i) => {
          const bx = xb(i)!;
          let acc = 0;
          return (
            <g key={i}>
              {d.rows.map((r, k) => {
                const v = Math.max(0, r.values[i]);
                if (grouped) {
                  const w = inner.bandwidth();
                  const top = y(r.values[i]);
                  return <rect key={k} x={bx + inner(k)!} y={Math.min(top, zero)} width={w} height={Math.max(1, Math.abs(zero - top))} rx={barRadius(theme, w)} fill={colors[k]} />;
                }
                const y0 = y(acc);
                acc += v;
                const y1 = y(acc);
                const isTop = k === d.rows.length - 1;
                return <rect key={k} x={bx} y={y1} width={xb.bandwidth()} height={Math.max(0, y0 - y1 - (isTop ? 0 : 2))} rx={isTop ? Math.min(barRadius(theme, xb.bandwidth()), xb.bandwidth() / 3) : theme.chart.barEnd === 'square' ? 0 : 2} fill={colors[k]} />;
              })}
              {!grouped && density !== 'compact' ? (
                <text x={bx + xb.bandwidth() / 2} y={y(totals[i]) - 8} textAnchor="middle" fontSize={12.5} fontWeight={600} fill={theme.color.inkSoft}>
                  {formatShort(totals[i], d.kind, unit, d.countSuffix)}
                </text>
              ) : null}
              <text x={bx + xb.bandwidth() / 2} y={bodyH - 4} textAnchor="middle" fontSize={12.5} fill={theme.color.muted}>
                {c}
              </text>
            </g>
          );
        })}
      </svg>
    </WidgetFrame>
  );
}

// ── 히트맵: 행 × 열 강도. 값이 클수록 진한 색 ──
export function HeatmapWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'heatmap'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const ramp = theme.palette[widget.style.color];
  const density = densityOf(width, height);
  if (!valid(d)) {
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <EmptyState theme={theme} text="데이터가 없습니다" />
      </WidgetFrame>
    );
  }
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 8;
  const all = d.rows.flatMap((r) => r.values);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const t = (v: number) => (hi === lo ? 0.6 : (v - lo) / (hi - lo));
  const labelW = density === 'compact' ? 0 : Math.min(84, bodyW * 0.2);
  const headH = 22;
  const gap = widget.variant === 'dots' ? 6 : 4;
  const cw = (bodyW - labelW - gap * (d.columns.length - 1)) / d.columns.length;
  const ch = (bodyH - headH - gap * (d.rows.length - 1)) / d.rows.length;
  const showVal = density === 'expanded' && cw > 46 && ch > 28 && widget.variant !== 'dots';
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={density === 'compact' ? undefined : `낮음 → 높음`}>
      <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, ...tabular }}>
        {d.columns.map((c, j) => (
          <text key={j} x={labelW + j * (cw + gap) + cw / 2} y={14} textAnchor="middle" fontSize={12} fill={theme.color.muted}>
            {c}
          </text>
        ))}
        {d.rows.map((r, i) => (
          <g key={i}>
            {labelW ? (
              <text x={labelW - 10} y={headH + i * (ch + gap) + ch / 2 + 4} textAnchor="end" fontSize={12.5} fill={theme.color.inkSoft}>
                {r.label}
              </text>
            ) : null}
            {r.values.map((v, j) => {
              const k = t(v);
              const x = labelW + j * (cw + gap);
              const yy = headH + i * (ch + gap);
              if (widget.variant === 'dots') {
                const rr = (Math.min(cw, ch) / 2) * (0.25 + 0.75 * k);
                return <circle key={j} cx={x + cw / 2} cy={yy + ch / 2} r={rr} fill={ramp.solid} opacity={0.35 + 0.65 * k} />;
              }
              return (
                <g key={j}>
                  <rect x={x} y={yy} width={cw} height={ch} rx={Math.min(8, ch / 4)} fill={k < 0.04 ? theme.color.track : ramp.solid} opacity={k < 0.04 ? 1 : 0.14 + 0.86 * k} />
                  {showVal ? (
                    <text x={x + cw / 2} y={yy + ch / 2 + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill={k > 0.55 ? '#fff' : theme.color.inkSoft}>
                      {formatShort(v, d.kind, unit, d.countSuffix)}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        ))}
      </svg>
    </WidgetFrame>
  );
}
