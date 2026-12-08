import { DotMatrixKpi } from './dimensional';
import { useId } from 'react';
import { area, line, curveMonotoneX } from 'd3-shape';
import { scaleLinear } from 'd3-scale';
import type { WidgetInstance } from '@/shared-types';
import { BASIS_LABEL, deltaOf, fmtDelta, formatFull, formatShort, formatValue, judge } from './format';
import { KpiIconCard, KpiRing } from './enterprise';
import { barRadius, PAD, TITLE_H, WidgetFrame, densityOf, tabular, type WidgetRenderProps } from './shared';

/**
 * KPI — 크기에 따라 정보가 달라진다.
 *  compact: 숫자 + 증감 / regular: + 전월 값(추이선 variant는 작은 추이선) /
 *  expanded: 숫자 위, 아래에 추이 그래프(에디토리얼=막대, 추이선=영역)와 기간 라벨
 */
export function KpiWidget(props: WidgetRenderProps<WidgetInstance<'kpi'>>) {
  if (props.widget.variant === 'icon') return <KpiIconCard {...props} />;
  if (props.widget.variant === 'ring') return <KpiRing {...props} />;
  if (props.widget.variant === 'dotmatrix') return <DotMatrixKpi {...props} />;
  return <KpiBase {...props} />;
}

function KpiBase({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'kpi'>>) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const unit = widget.style.currencyUnit;
  const f = formatValue(d.value, d.kind, unit, d.countSuffix);
  // 퍼센트 지표는 %p, 나머지는 증감률. 이전 값이 없거나 0이면 표시하지 않는다(임의로 만들지 않음)
  const dl = deltaOf(d.value, d.previous, d.kind);
  const change = dl ? dl.amount : null;
  const verdict = dl ? judge(dl.amount, d.polarity) : null;
  const good = verdict === null ? null : verdict !== 'bad';
  const deltaColor = verdict === null || verdict === 'flat' ? theme.color.muted : verdict === 'good' ? theme.color.positive : theme.color.negative;
  const basis = BASIS_LABEL[d.basis ?? 'mom'];
  // 색만으로 판단하지 않도록 말로도 표시
  const verdictWord = verdict === 'good' ? '개선' : verdict === 'bad' ? '악화' : '보합';
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const density = densityOf(width, height);
  const hasSeries = d.series.length >= 2;
  const large = widget.variant === 'large';
  const chart = !large && widget.variant !== 'comparison' && widget.variant !== 'delta' && hasSeries && (density === 'expanded' || (widget.variant === 'sparkline' && density === 'regular'));
  const chartH = !chart ? 0 : density === 'expanded' ? Math.max(90, bodyH * 0.5) : Math.max(36, bodyH * 0.34);

  const avail = bodyH - chartH - (change === null ? 0 : 40) - 12;
  const fitByWidth = bodyW / Math.max(4, f.number.length * 0.62 + (f.prefix ? 0.7 : 0) + (f.suffix ? 0.9 : 0));
  const numberSize = Math.max(30, Math.min(avail * 0.92, fitByWidth, large ? 260 : density === 'expanded' ? 132 : 104));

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
            background: verdict === 'flat' ? 'rgba(120,124,140,0.1)' : good ? 'rgba(31,157,122,0.1)' : 'rgba(217,83,79,0.1)',
            color: deltaColor,
            fontWeight: 600,
          }}
        >
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
            <path d={change >= 0 ? 'M5 1L9.5 8.5H0.5Z' : 'M5 9L0.5 1.5H9.5Z'} fill={deltaColor} />
          </svg>
          {fmtDelta(dl!)}
          {density !== 'compact' ? <span style={{ fontWeight: 500, fontSize: 13, marginLeft: 2 }}>{verdictWord}</span> : null}
        </span>
        {density !== 'compact' ? <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{basis} {formatFull(d.previous!, d.kind, unit, d.countSuffix)}</span> : null}
      </div>
    );

  // Delta Focus: 변화율이 주인공. 값은 보조로
  if (widget.variant === 'delta' && change !== null) {
    const size = Math.max(36, Math.min(bodyH * 0.5, bodyW / 4.6, 150));
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', ...tabular }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: size * 0.12, color: deltaColor, lineHeight: 0.9 }}>
            <svg width={size * 0.42} height={size * 0.42} viewBox="0 0 10 10" aria-hidden>
              <path d={change >= 0 ? 'M5 0.8L9.6 9.2H0.4Z' : 'M5 9.2L0.4 0.8H9.6Z'} fill={deltaColor} />
            </svg>
            <span style={{ fontSize: size, fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking }}>
              {Math.abs(change).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              <span style={{ fontSize: '0.45em', marginLeft: 3 }}>{dl!.unit}</span>
            </span>
          </div>
          <div style={{ display: 'flex', gap: 18, alignItems: 'baseline', fontSize: 15, color: theme.color.muted, flexWrap: 'wrap' }}>
            <span>
              이번 <b style={{ color: theme.color.ink, fontWeight: 650 }}>{formatShort(d.value, d.kind, unit, d.countSuffix)}</b>
            </span>
            <span>
              {basis} <b style={{ color: theme.color.inkSoft, fontWeight: 500 }}>{formatShort(d.previous!, d.kind, unit, d.countSuffix)}</b>
            </span>
          </div>
        </div>
      </WidgetFrame>
    );
  }

  // 비교: 이번 값과 이전 값을 같은 0 기준의 가로 막대로 (길이 = 실제 값 비율)
  if (widget.variant === 'comparison' && d.previous !== null && Number.isFinite(d.previous)) {
    const hi = Math.max(Math.abs(d.value), Math.abs(d.previous), 1);
    const rowH = Math.max(14, Math.min(30, bodyH * 0.12));
    const rows: [string, number, boolean][] = [
      ['이번', d.value, true],
      [basis, d.previous, false],
    ];
    const cmpSize = Math.max(28, Math.min(bodyH * 0.34, fitByWidth, 96));
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', ...tabular }}>
            <span style={{ fontSize: cmpSize, fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>
              {f.prefix ? <span style={{ fontSize: '0.42em', color: theme.color.muted, marginRight: 4 }}>{f.prefix}</span> : null}
              {f.number}
              {f.suffix ? <span style={{ fontSize: '0.4em', marginLeft: 2 }}>{f.suffix}</span> : null}
            </span>
            {delta}
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            {rows.map(([lbl, v, cur]) => (
              <div key={lbl} style={{ display: 'grid', gridTemplateColumns: '40px 1fr auto', alignItems: 'center', gap: 10, fontSize: 13.5, ...tabular }}>
                <span style={{ color: theme.color.muted }}>{lbl}</span>
                <div style={{ height: rowH, borderRadius: theme.chart.barEnd === 'square' ? 0 : rowH / 2, background: theme.color.track, overflow: 'hidden' }}>
                  <div style={{ width: `${(Math.abs(v) / hi) * 100}%`, height: '100%', borderRadius: 'inherit', background: cur ? ramp.solid : ramp.soft }} />
                </div>
                <span style={{ color: cur ? theme.color.ink : theme.color.muted, fontWeight: cur ? 650 : 450 }}>{formatShort(v, d.kind, unit, d.countSuffix)}</span>
              </div>
            ))}
          </div>
        </div>
      </WidgetFrame>
    );
  }

  const bigNum = (size: number) => (
    <span style={{ fontSize: size, fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1, whiteSpace: 'nowrap' }}>
      {f.prefix ? <span style={{ fontSize: '0.42em', color: theme.color.muted, marginRight: 4 }}>{f.prefix}</span> : null}
      {f.number}
      {f.suffix ? <span style={{ fontSize: '0.4em', marginLeft: 2 }}>{f.suffix}</span> : null}
    </span>
  );

  // Target Metric: 비교 값(목표·예산·전기) 대비 달성 정도. 막대 끝 눈금 = 비교 값, 넘으면 넘친 만큼 표시
  if (widget.variant === 'target' && d.previous !== null && Number.isFinite(d.previous) && d.previous > 0 && d.value >= 0) {
    const rate = (d.value / d.previous) * 100;
    const scaleMax = Math.max(d.value, d.previous);
    const tx = (d.previous / scaleMax) * 100;
    const fw = (d.value / scaleMax) * 100;
    const barH = Math.max(12, Math.min(22, bodyH * 0.1));
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={`${basis} 대비`}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', ...tabular }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
            {bigNum(Math.max(30, Math.min(bodyH * 0.36, fitByWidth * 0.85, 110)))}
            <span style={{ fontSize: Math.max(18, Math.min(30, bodyH * 0.13)), fontWeight: 700, color: deltaColor }}>{rate.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}%</span>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ position: 'relative', height: barH + 10 }}>
              <div style={{ position: 'absolute', left: 0, right: 0, top: 5, height: barH, borderRadius: barH / 2, background: theme.color.track }} />
              <div style={{ position: 'absolute', left: 0, top: 5, width: `${fw}%`, height: barH, borderRadius: barH / 2, background: verdict === 'bad' ? theme.color.negative : ramp.solid }} />
              <div style={{ position: 'absolute', left: `calc(${tx}% - 1.5px)`, top: 0, width: 3, height: barH + 10, borderRadius: 2, background: theme.color.ink }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: theme.color.muted }}>
              <span>
                {basis} <b style={{ color: theme.color.inkSoft, fontWeight: 600 }}>{formatShort(d.previous, d.kind, unit, d.countSuffix)}</b>
              </span>
              <span style={{ color: deltaColor, fontWeight: 600 }}>
                {d.value >= d.previous ? '+' : '−'}
                {formatShort(Math.abs(d.value - d.previous), d.kind, unit, d.countSuffix)} {verdictWord}
              </span>
            </div>
          </div>
        </div>
      </WidgetFrame>
    );
  }

  // Stacked Metric: 큰 숫자 아래로 비교 값·차이·증감을 같은 열에 정렬
  if (widget.variant === 'stacked' && dl) {
    const diff = d.value - d.previous!;
    const rows: [string, string, string?][] = [
      [basis, formatFull(d.previous!, d.kind, unit, d.countSuffix)],
      ['차이', `${diff >= 0 ? '+' : '−'}${formatFull(Math.abs(diff), d.kind, unit, d.countSuffix)}`, deltaColor],
      ['증감', `${dl.amount >= 0 ? '+' : '−'}${fmtDelta(dl)} ${verdictWord}`, deltaColor],
    ];
    // 줄이 들어갈 만큼만 보여준다 (잘리지 않게): 높이가 작으면 차이 → 비교 값 순으로 생략
    const rowH = 33;
    const numMax = Math.max(30, Math.min(fitByWidth, 120));
    const fitRows = Math.max(1, Math.min(3, Math.floor((bodyH - Math.min(numMax, 44) - 8) / rowH)));
    const shownRows = fitRows >= 3 ? rows : fitRows === 2 ? [rows[0], rows[2]] : [rows[2]];
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', ...tabular }}>
          {bigNum(Math.max(30, Math.min(bodyH - shownRows.length * rowH - 8, numMax)))}
          <div style={{ display: 'grid' }}>
            {shownRows.map(([k, v, c]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '7px 0', borderTop: `1px solid ${theme.color.hairline}`, fontSize: 14.5 }}>
                <span style={{ color: theme.color.muted }}>{k}</span>
                <span style={{ color: c ?? theme.color.inkSoft, fontWeight: 600, whiteSpace: 'nowrap' }}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      </WidgetFrame>
    );
  }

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
                <rect x={i * (bw + gap)} y={ch - h} width={bw} height={h} rx={Math.min(barRadius(theme, bw), h / 2)} fill={last ? ramp.solid : ramp.soft} />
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
      const gid = `kpig${uid}`;
      chartEl = (
        <svg width={bodyW} height={chartH} style={{ position: 'absolute', left: 0, bottom: 0 }} aria-hidden>
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={ramp.solid} stopOpacity={0.22} />
              <stop offset="1" stopColor={ramp.solid} stopOpacity={0} />
            </linearGradient>
          </defs>
          {fill ? <path d={fill} fill={`url(#${gid})`} /> : null}
          {theme.chart.glow ? <path d={path} fill="none" stroke={ramp.solid} strokeWidth={theme.chart.stroke * 4} strokeOpacity={0.15} strokeLinecap="round" /> : null}
          <path d={path} fill="none" stroke={ramp.solid} strokeWidth={theme.chart.stroke} strokeLinecap="round" />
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
          <span style={{ fontSize: numberSize, fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking }}>{f.number}</span>
          {f.suffix ? <span style={{ fontSize: numberSize * 0.4, fontWeight: 600, color: theme.color.inkSoft, marginLeft: 2 }}>{f.suffix}</span> : null}
        </div>
        {delta}
      </div>
      {chartEl}
    </WidgetFrame>
  );
}
