// 업무 보고 위젯 — 워터폴 · 트리맵 · 콤보 · 상태 요약. 모두 범용 데이터 구조이며 실제 값으로 계산한다.
import { line, curveMonotoneX } from 'd3-shape';
import { scaleBand } from 'd3-scale';
import type { SeriesPoint, WidgetInstance } from '@/shared-types';
import type { DashboardTheme } from '@/theme-engine';
import { formatShort, formatTick, unitLabel } from './format';
import { EmptyState, PAD, TITLE_H, WidgetFrame, densityOf, gridLine, tabular, valueScale, type WidgetRenderProps } from './shared';
import { axisWidth, onColor } from './chartkit';
import { WARN } from './report';

// ── 워터폴 ──────────────────────────────────────────────
export interface WaterfallBar {
  label: string;
  kind: 'up' | 'down' | 'total';
  from: number;
  to: number;
  delta: number;
}
/** 누적 계산: 증감 항목은 이전 합계에서 출발, 합계 항목은 그때까지의 합 (입력 값은 쓰지 않음) */
export function waterfallBars(items: { label: string; value: number; total?: boolean }[]): WaterfallBar[] {
  let run = 0;
  return items.map((it) => {
    if (it.total) return { label: it.label, kind: 'total', from: 0, to: run, delta: run };
    const v = Number.isFinite(it.value) ? it.value : 0;
    const bar: WaterfallBar = { label: it.label, kind: v >= 0 ? 'up' : 'down', from: run, to: run + v, delta: v };
    run += v;
    return bar;
  });
}

export function WaterfallWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'waterfall'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const ramp = theme.palette[widget.style.color];
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 8;
  const density = densityOf(width, height);
  const aside = density === 'compact' ? undefined : `단위 ${unitLabel(d.kind, unit, d.countSuffix)}`;
  const bars = waterfallBars(d.items);
  if (!bars.length) {
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <EmptyState theme={theme} text="항목이 없습니다" />
      </WidgetFrame>
    );
  }
  const fmt = (n: number) => formatShort(n, d.kind, unit, d.countSuffix);
  const sign = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`;
  // 증가 = 좋음 / 감소 = 나쁨 (지표 방향 설정 반영)
  const upGood = d.polarity !== 'down-good';
  const colorOf = (b: WaterfallBar) => (b.kind === 'total' ? ramp.solid : (b.kind === 'up') === upGood ? theme.color.positive : theme.color.negative);
  const bottom = 34;
  const top = 26;
  const { scale: y, ticks } = valueScale(bars.flatMap((b) => [b.from, b.to]), [bodyH - bottom, top], 4);
  const axisW = density === 'compact' ? 0 : axisWidth(ticks.map((t) => formatTick(t, d.kind, unit, d.countSuffix)));
  const xb = scaleBand<number>().domain(bars.map((_, i) => i)).range([axisW + 6, bodyW]).paddingInner(widget.variant === 'slim' ? 0.55 : 0.3);
  const bw = xb.bandwidth();
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={aside}>
      <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, overflow: 'visible', ...tabular }}>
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
        {bars.map((b, i) => {
          const x = xb(i)!;
          const y0 = Math.min(y(b.from), y(b.to));
          const h = Math.max(1.5, Math.abs(y(b.to) - y(b.from)));
          const c = colorOf(b);
          const next = bars[i + 1];
          const r = widget.variant === 'slim' ? Math.min(bw / 2, 6) : Math.min(4, bw / 6);
          return (
            <g key={i}>
              {next ? <line x1={x + bw} x2={xb(i + 1)!} y1={y(b.to)} y2={y(b.to)} stroke={theme.color.muted} strokeWidth={1} strokeDasharray="3 3" /> : null}
              <rect x={x} y={y0} width={bw} height={h} rx={r} fill={c} opacity={b.kind === 'total' ? 1 : 0.88} />
              <text x={x + bw / 2} y={y0 - 7} textAnchor="middle" fontSize={12.5} fontWeight={b.kind === 'total' ? 700 : 600} fill={b.kind === 'total' ? ramp.ink : c}>
                {b.kind === 'total' ? fmt(b.to) : sign(b.delta)}
              </text>
              <text x={x + bw / 2} y={bodyH - 16} textAnchor="middle" fontSize={12} fill={b.kind === 'total' ? theme.color.ink : theme.color.muted} fontWeight={b.kind === 'total' ? 600 : 400}>
                {b.label.length > 7 && bw < 70 ? `${b.label.slice(0, 6)}…` : b.label}
              </text>
              <text x={x + bw / 2} y={bodyH - 1} textAnchor="middle" fontSize={10.5} fill={theme.color.muted}>
                {b.kind === 'total' ? '합계' : b.kind === 'up' ? '증가' : '감소'}
              </text>
            </g>
          );
        })}
      </svg>
    </WidgetFrame>
  );
}

// ── 트리맵 (squarified) ─────────────────────────────────
export interface Tile extends SeriesPoint {
  x: number;
  y: number;
  w: number;
  h: number;
  index: number;
}
/** Squarified treemap: 면적 = 값 비율. 0 이하 값은 제외 */
export function squarify(items: SeriesPoint[], W: number, H: number): Tile[] {
  const data = items.map((p, index) => ({ ...p, index })).filter((p) => p.value > 0).sort((a, b) => b.value - a.value);
  const total = data.reduce((a, p) => a + p.value, 0);
  if (!total || W <= 0 || H <= 0) return [];
  const k = (W * H) / total;
  const out: Tile[] = [];
  let rect = { x: 0, y: 0, w: W, h: H };
  let row: typeof data = [];
  const worst = (r: typeof data, side: number) => {
    const s = r.reduce((a, p) => a + p.value * k, 0);
    const mx = Math.max(...r.map((p) => p.value * k));
    const mn = Math.min(...r.map((p) => p.value * k));
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
  };
  const layout = (r: typeof data) => {
    const s = r.reduce((a, p) => a + p.value * k, 0);
    if (rect.w >= rect.h) {
      const w = s / rect.h;
      let y = rect.y;
      r.forEach((p) => {
        const h = (p.value * k) / w;
        out.push({ ...p, x: rect.x, y, w, h });
        y += h;
      });
      rect = { x: rect.x + w, y: rect.y, w: rect.w - w, h: rect.h };
    } else {
      const h = s / rect.w;
      let x = rect.x;
      r.forEach((p) => {
        const w = (p.value * k) / h;
        out.push({ ...p, x, y: rect.y, w, h });
        x += w;
      });
      rect = { x: rect.x, y: rect.y + h, w: rect.w, h: rect.h - h };
    }
  };
  for (const p of data) {
    const side = Math.min(rect.w, rect.h);
    if (!row.length || worst([...row, p], side) <= worst(row, side)) row.push(p);
    else {
      layout(row);
      row = [p];
    }
  }
  if (row.length) layout(row);
  return out;
}

export function TreemapWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'treemap'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 8;
  const aside = `단위 ${unitLabel(d.kind, unit, d.countSuffix)}`;
  const total = d.series.reduce((a, p) => a + (p.value > 0 ? p.value : 0), 0);
  const tiles = squarify(d.series, bodyW, bodyH);
  const skipped = d.series.filter((p) => !(p.value > 0)).length;
  if (!tiles.length) {
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <EmptyState theme={theme} text="0보다 큰 항목이 필요합니다" />
      </WidgetFrame>
    );
  }
  const gap = widget.variant === 'mosaic' ? 1 : 5;
  const mono = widget.variant === 'mono';
  const ramp = theme.palette[widget.style.color];
  const colors = theme.categorical;
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={skipped ? `${aside} · 0 이하 ${skipped}개 제외` : aside}>
      <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8, ...tabular }}>
        {tiles.map((t, k) => {
          const fill = mono ? ramp.solid : colors[t.index % colors.length];
          const op = mono ? 1 - (k / tiles.length) * 0.7 : 1;
          const w = Math.max(0, t.w - gap);
          const h = Math.max(0, t.h - gap);
          const ink = mono && op < 0.55 ? theme.color.ink : onColor(fill);
          const big = w > 90 && h > 54;
          const pct = ((t.value / total) * 100).toFixed(1);
          return (
            <g key={k}>
              <rect x={t.x + gap / 2} y={t.y + gap / 2} width={w} height={h} rx={widget.variant === 'mosaic' ? 0 : Math.min(10, w / 6, h / 6)} fill={fill} opacity={op} />
              {w > 46 && h > 30 ? (
                <>
                  <text x={t.x + gap / 2 + 10} y={t.y + gap / 2 + (big ? 24 : 19)} fontSize={big ? 14 : 12} fontWeight={650} fill={ink}>
                    {t.label.length * 13 > w ? `${t.label.slice(0, Math.max(1, Math.floor(w / 14)))}…` : t.label}
                  </text>
                  {big ? (
                    <text x={t.x + gap / 2 + 10} y={t.y + gap / 2 + h - 12} fontSize={Math.min(26, Math.max(15, h * 0.2))} fontWeight={700} fill={ink}>
                      {pct}%
                      {w > 150 ? (
                        <tspan fontSize={12} fontWeight={500} dx={6}>
                          {formatShort(t.value, d.kind, unit, d.countSuffix)}
                        </tspan>
                      ) : null}
                    </text>
                  ) : null}
                </>
              ) : null}
            </g>
          );
        })}
      </svg>
    </WidgetFrame>
  );
}

// ── 콤보 (막대 + 선, 좌우 축) ─────────────────────────────
export function ComboWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'combo'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const ramp = theme.palette[widget.style.color];
  const bodyW = width - PAD * 2;
  const density = densityOf(width, height);
  const legendH = 24;
  const bodyH = height - PAD * 2 - TITLE_H - 8 - legendH;
  const bars = d.rows[0];
  const ln = d.rows[1];
  if (!bars || d.columns.length < 2 || bars.values.length !== d.columns.length) {
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <EmptyState theme={theme} text="막대 계열(1행)과 열 2개 이상이 필요합니다" />
      </WidgetFrame>
    );
  }
  const lineColor = theme.categorical.find((c) => c.toLowerCase() !== ramp.solid.toLowerCase()) ?? theme.color.ink;
  const bottom = 24;
  const { scale: y, ticks } = valueScale(bars.values, [bodyH - bottom, 18], 4);
  const lineVals = ln ? ln.values : [];
  const { scale: y2, ticks: ticks2 } = valueScale(lineVals.length ? lineVals : [0, 1], [bodyH - bottom, 18], 4);
  const axisL = density === 'compact' ? 0 : axisWidth(ticks.map((t) => formatTick(t, d.kind, unit, d.countSuffix)));
  const axisR = ln && density !== 'compact' ? axisWidth(ticks2.map((t) => formatTick(t, d.lineKind ?? d.kind, unit)), 36) : 0;
  const xb = scaleBand<number>().domain(d.columns.map((_, i) => i)).range([axisL + 6, bodyW - axisR - 6]).paddingInner(0.34);
  const bw = xb.bandwidth();
  const cx = (i: number) => xb(i)! + bw / 2;
  const zero = y(0);
  const last = d.columns.length - 1;
  const lk = d.lineKind ?? d.kind;
  const gen = line<number>().x((_, i) => cx(i)).y((v) => y2(v));
  const linePath = ln ? ((widget.variant === 'smooth' ? gen.curve(curveMonotoneX) : gen)(ln.values) ?? '') : '';
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 4, display: 'flex', gap: 18, fontSize: 13, color: theme.color.inkSoft, ...tabular }}>
        <span style={{ display: 'inline-flex', gap: 7, alignItems: 'center' }}>
          <i style={{ width: 12, height: 12, borderRadius: 3, background: ramp.solid }} />
          {bars.label} <em style={{ fontStyle: 'normal', color: theme.color.muted }}>· 왼쪽 축 {unitLabel(d.kind, unit, d.countSuffix)}</em>
        </span>
        {ln ? (
          <span style={{ display: 'inline-flex', gap: 7, alignItems: 'center' }}>
            <i style={{ width: 16, height: 3, borderRadius: 2, background: lineColor }} />
            {ln.label} <em style={{ fontStyle: 'normal', color: theme.color.muted }}>· 오른쪽 축 {unitLabel(lk, unit)}</em>
          </span>
        ) : null}
      </div>
      <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 8 + legendH, overflow: 'visible', ...tabular }}>
        {ticks.map((t) => (
          <g key={`l${t}`}>
            <line x1={axisL} x2={bodyW - axisR} y1={y(t)} y2={y(t)} {...(gridLine(theme, t === 0) ?? { stroke: 'transparent' })} />
            {axisL ? (
              <text x={axisL - 10} y={y(t) + 4} textAnchor="end" fontSize={12} fill={theme.color.muted}>
                {formatTick(t, d.kind, unit, d.countSuffix)}
              </text>
            ) : null}
          </g>
        ))}
        {axisR
          ? ticks2.map((t) => (
              <text key={`r${t}`} x={bodyW - axisR + 10} y={y2(t) + 4} fontSize={12} fill={lineColor}>
                {formatTick(t, lk, unit)}
              </text>
            ))
          : null}
        {bars.values.map((v, i) => (
          <g key={i}>
            <rect x={xb(i)} y={Math.min(zero, y(v))} width={bw} height={Math.max(1, Math.abs(y(v) - zero))} rx={Math.min(6, bw / 4)} fill={i === last ? ramp.solid : ramp.soft} />
            <text x={cx(i)} y={bodyH - 4} textAnchor="middle" fontSize={12.5} fill={i === last ? theme.color.ink : theme.color.muted} fontWeight={i === last ? 600 : 400}>
              {d.columns[i]}
            </text>
          </g>
        ))}
        {ln ? (
          <>
            <path d={linePath} fill="none" stroke={lineColor} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
            {ln.values.map((v, i) => (
              <circle key={i} cx={cx(i)} cy={y2(v)} r={i === last ? 5.5 : 3.5} fill={i === last ? lineColor : theme.color.surface} stroke={lineColor} strokeWidth={2} />
            ))}
            <text x={cx(last)} y={y2(ln.values[last]) - 12} textAnchor="middle" fontSize={13} fontWeight={700} fill={lineColor}>
              {formatShort(ln.values[last], lk, unit)}
            </text>
          </>
        ) : null}
      </svg>
    </WidgetFrame>
  );
}

// ── 상태 요약 ───────────────────────────────────────────
const STATUS = {
  ok: { word: '정상', mark: 'M5 0.8a4.2 4.2 0 110 8.4 4.2 4.2 0 010-8.4z' },
  warn: { word: '주의', mark: 'M5 0.6L9.6 9.2H0.4Z' },
  risk: { word: '위험', mark: 'M5 0.4L9.6 5L5 9.6L0.4 5Z' },
  off: { word: '중지', mark: 'M1.5 1.5h7v7h-7z' },
} as const;
export function statusColor(theme: DashboardTheme, s: keyof typeof STATUS) {
  return s === 'ok' ? theme.color.positive : s === 'warn' ? WARN : s === 'risk' ? theme.color.negative : theme.color.muted;
}

export function StatusWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'status'>>) {
  const items = widget.data.items;
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  if (!items.length) {
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <EmptyState theme={theme} text="항목을 추가하세요" />
      </WidgetFrame>
    );
  }
  const counts = (['ok', 'warn', 'risk', 'off'] as const).map((k) => ({ k, n: items.filter((i) => i.status === k).length })).filter((c) => c.n);
  const grid = widget.variant !== 'list';
  const cols = grid ? Math.max(1, Math.min(items.length, Math.floor(bodyW / 190))) : 1;
  const rows = Math.ceil(items.length / cols);
  const headH = 34;
  const cellH = (bodyH - headH - (rows - 1) * 8) / rows;
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateRows: `${headH}px 1fr`, ...tabular }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', fontSize: 13.5 }}>
          {counts.map(({ k, n }) => (
            <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: statusColor(theme, k), fontWeight: 650 }}>
              <svg width={10} height={10} viewBox="0 0 10 10" aria-hidden>
                <path d={STATUS[k].mark} fill="currentColor" />
              </svg>
              {STATUS[k].word} {n}
            </span>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: grid ? 8 : 0, alignContent: 'start', overflow: 'hidden' }}>
          {items.map((it, i) => {
            const c = statusColor(theme, it.status);
            return grid ? (
              <div key={i} style={{ position: 'relative', height: Math.max(48, cellH), borderRadius: theme.radius.inner, background: theme.color.track, padding: '10px 12px 10px 16px', overflow: 'hidden', display: 'grid', alignContent: 'space-between' }}>
                <i style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: c }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13.5 }}>
                  <b style={{ fontWeight: 600, color: theme.color.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.label}</b>
                  <span style={{ color: c, fontWeight: 700, fontSize: 12.5, whiteSpace: 'nowrap' }}>{STATUS[it.status].word}</span>
                </div>
                <div style={{ fontSize: Math.min(26, Math.max(16, cellH * 0.3)), fontWeight: 650, color: theme.color.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.value}</div>
                {cellH > 86 && it.note ? <div style={{ fontSize: 12.5, color: theme.color.muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.note}</div> : null}
              </div>
            ) : (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '14px 1fr auto auto', gap: 10, alignItems: 'center', padding: '9px 0', borderBottom: `1px solid ${theme.color.hairline}`, fontSize: 14 }}>
                <svg width={10} height={10} viewBox="0 0 10 10" aria-hidden>
                  <path d={STATUS[it.status].mark} fill={c} />
                </svg>
                <span style={{ color: theme.color.ink, fontWeight: 550, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {it.label}
                  {it.note ? <span style={{ color: theme.color.muted, fontWeight: 400, marginLeft: 8 }}>{it.note}</span> : null}
                </span>
                <span style={{ color: theme.color.inkSoft, fontWeight: 600 }}>{it.value}</span>
                <span style={{ color: c, fontWeight: 700, fontSize: 12.5, minWidth: 30, textAlign: 'right' }}>{STATUS[it.status].word}</span>
              </div>
            );
          })}
        </div>
      </div>
    </WidgetFrame>
  );
}
