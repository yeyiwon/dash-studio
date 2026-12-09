import { arc, pie, type PieArcDatum } from 'd3-shape';
import type { SeriesPoint, WidgetInstance } from '@/shared-types';
import { formatShort, formatValue, unitLabel } from './format';
import { EmptyState, PAD, TITLE_H, WidgetFrame, densityOf, tabular, type WidgetRenderProps } from './shared';

export function DonutWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'donut'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 8;
  const segs = d.segments.filter((s) => Number.isFinite(s.value) && s.value > 0);
  const total = segs.reduce((a, s) => a + s.value, 0);
  const aside = `단위 ${unitLabel(d.kind, unit, d.countSuffix)}`;
  if (total <= 0) {
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <EmptyState theme={theme} text="0보다 큰 항목이 필요합니다" />
      </WidgetFrame>
    );
  }
  const colors = theme.categorical;
  const semi = widget.variant === 'semi';
  const pct = (v: number) => ((v / total) * 100).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const totalF = formatValue(total, d.kind, unit, d.countSuffix);

  // 크기별 정보 구성: 작으면 큰 항목 몇 개와 비율만, 보통이면 전체 범례, 크면 범례 + 한 줄 요약
  const density = densityOf(width, height);
  const limit = density === 'compact' ? 3 : segs.length;
  const legend = (cols: number, rowGap: number, fontSize: number, width?: number) => {
    // 작을 때는 큰 항목부터 (색은 원래 항목 순서를 유지)
    const order = segs.map((s, i) => ({ s, i }));
    const shown = (limit < segs.length ? [...order].sort((a, b) => b.s.value - a.s.value).slice(0, limit) : order);
    const rest = segs.length - shown.length;
    const restSum = segs.reduce((a, x) => a + x.value, 0) - shown.reduce((a, x) => a + x.s.value, 0);
    // 칸이 좁으면 금액 열을 빼서 항목 이름이 잘리지 않게 한다(이름 · 비율이 먼저)
    const showValue = density !== 'compact' && (!width || width / cols >= 250);
    return (
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, rowGap, columnGap: 18, ...tabular }} data-density={density}>
        {shown.map(({ s, i }) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: showValue ? '10px 1fr auto auto' : '10px 1fr auto', alignItems: 'center', columnGap: 10, fontSize }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: colors[i % colors.length] }} />
            <span style={{ color: theme.color.inkSoft, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.label}</span>
            {showValue ? <span style={{ color: theme.color.muted, whiteSpace: 'nowrap' }}>{formatShort(s.value, d.kind, unit, d.countSuffix)}</span> : null}
            <span style={{ color: theme.color.ink, fontWeight: 600, minWidth: 46, textAlign: 'right' }}>{pct(s.value)}%</span>
          </div>
        ))}
        {rest > 0 ? <div style={{ fontSize: fontSize - 1.5, color: theme.color.muted, paddingLeft: 20 }}>외 {rest}개 항목 {pct(restSum)}%</div> : null}
      </div>
    );
  };
  const lead = segs.reduce((a, b) => (b.value > a.value ? b : a), segs[0]);
  const summary =
    density === 'expanded' && segs.length >= 2 ? (
      <p style={{ margin: '14px 0 0', fontSize: 13, lineHeight: 1.45, color: theme.color.inkSoft }} data-testid="donut-summary">
        가장 큰 항목은 ‘{lead.label}’로 전체의 {pct(lead.value)}%입니다.
      </p>
    ) : null;

  const pieGen = pie<SeriesPoint>().value((s) => s.value).sort(null);

  // 비율 막대: 하나의 100% 막대를 구성비대로 나눈다 (가로 길이 = 비율)
  // ── radial: 항목마다 한 줄의 원호. 원호 각도 = 전체 대비 비율 × 360° (큰 항목이 바깥) ──
  if (widget.variant === 'radial') {
    const sorted = segs.map((sg, i) => ({ sg, i })).sort((a, b) => b.sg.value - a.sg.value);
    const legendW = bodyW > bodyH * 1.25 ? Math.min(bodyW * 0.46, 300) : 0;
    const size = Math.min(bodyW - legendW - (legendW ? 20 : 0), bodyH);
    const cx = size / 2;
    const cy = size / 2;
    const n = sorted.length;
    const outer = size / 2 - 2;
    const inner = outer * 0.3;
    const ringW = (outer - inner) / n;
    const sw = ringW * 0.62;
    const ring = (k: number) => outer - k * ringW - ringW / 2;
    const q = (v: number) => Math.round(v * 100) / 100;
    const arcD = (r: number, frac: number) => {
      const a0 = -Math.PI / 2;
      const a1 = a0 + Math.min(frac, 0.9999) * Math.PI * 2;
      const large = frac > 0.5 ? 1 : 0;
      return `M${q(cx + r * Math.cos(a0))} ${q(cy + r * Math.sin(a0))}A${q(r)} ${q(r)} 0 ${large} 1 ${q(cx + r * Math.cos(a1))} ${q(cy + r * Math.sin(a1))}`;
    };
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <div style={{ position: 'absolute', inset: '6px 0 0 0', display: 'flex', alignItems: 'center', gap: 20 }}>
          <svg width={size} height={size} style={{ flex: 'none', ...tabular }}>
            {sorted.map(({ sg, i }, k) => (
              <g key={k}>
                <circle cx={cx} cy={cy} r={ring(k)} fill="none" stroke={theme.color.track} strokeWidth={sw} />
                <path d={arcD(ring(k), sg.value / total)} fill="none" stroke={colors[i % colors.length]} strokeWidth={sw} strokeLinecap={sw > 6 ? 'round' : 'butt'} />
              </g>
            ))}
            <text x={cx} y={cy + 5} textAnchor="middle" fontSize={Math.max(12, inner * 0.42)} fontWeight={700} fill={theme.color.ink}>
              {totalF.number}
              {totalF.suffix}
            </text>
          </svg>
          {legendW ? <div style={{ flex: 1, minWidth: 0 }}>{legend(1, 10, 14, legendW)}</div> : null}
        </div>
      </WidgetFrame>
    );
  }

  if (widget.variant === 'stackbar') {
    const barH = Math.max(18, Math.min(54, bodyH * 0.2));
    let acc = 0;
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <div style={{ position: 'absolute', inset: '8px 0 0 0', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, ...tabular }}>
            <span style={{ fontSize: 13, color: theme.color.muted }}>합계</span>
            <span style={{ fontSize: Math.max(24, Math.min(44, bodyH * 0.16)), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink }}>
              {totalF.number}
              <span style={{ fontSize: '0.5em', marginLeft: 2 }}>{totalF.suffix}</span>
            </span>
          </div>
          <svg width={bodyW} height={barH} aria-hidden>
            {segs.map((s, i) => {
              const x = (acc / total) * bodyW;
              const w = (s.value / total) * bodyW;
              acc += s.value;
              return <rect key={i} x={x + (i ? 1.5 : 0)} y={0} width={Math.max(0, w - (i ? 1.5 : 0))} height={barH} rx={theme.chart.barEnd === 'square' ? 0 : i === 0 || i === segs.length - 1 ? Math.min(barH / 2, 10) : 2} fill={colors[i % colors.length]} />;
            })}
          </svg>
          {legend(bodyW > 520 ? 2 : 1, 10, 13.5)}
        </div>
      </WidgetFrame>
    );
  }

  if (semi) {
    const legendRows = Math.ceil(segs.length / 2);
    const legendH = legendRows * 26;
    const r = Math.max(40, Math.min(bodyW / 2 - 8, bodyH - legendH - 24));
    const inner = r * 0.68;
    const arcs = pieGen.startAngle(-Math.PI / 2).endAngle(Math.PI / 2).padAngle(0.012)(segs);
    const gen = arc<PieArcDatum<SeriesPoint>>().innerRadius(inner).outerRadius(r).cornerRadius(3);
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={aside}>
        <svg width={bodyW} height={r + 8} style={{ position: 'absolute', left: 0, top: 8 }}>
          <g transform={`translate(${bodyW / 2}, ${r + 4})`}>
            {arcs.map((a, i) => (
              <path key={i} d={gen(a) ?? ''} fill={colors[i % colors.length]} />
            ))}
          </g>
        </svg>
        <div style={{ position: 'absolute', left: 0, right: 0, top: r - inner * 0.55, textAlign: 'center', ...tabular }}>
          <div style={{ fontSize: 13, color: theme.color.muted }}>합계</div>
          <div style={{ fontSize: Math.max(22, inner * 0.34), fontWeight: theme.numberWeight, color: theme.color.ink, letterSpacing: theme.numberTracking }}>
            <span style={{ fontSize: '0.55em', color: theme.color.muted, fontWeight: 500 }}>{totalF.prefix}</span>
            {totalF.number}
            <span style={{ fontSize: '0.5em', marginLeft: 2 }}>{totalF.suffix}</span>
          </div>
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>{legend(2, 10, 13.5)}</div>
      </WidgetFrame>
    );
  }

  const r = Math.max(40, Math.min(bodyH / 2 - 4, bodyW * 0.24));
  const inner = r * 0.62;
  const arcs = pieGen.startAngle(0).endAngle(Math.PI * 2).padAngle(0.012)(segs);
  const gen = arc<PieArcDatum<SeriesPoint>>().innerRadius(inner).outerRadius(r).cornerRadius(3);
  const donutW = r * 2 + 8;
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={aside}>
      <div style={{ position: 'absolute', inset: '8px 0 0 0', display: 'flex', alignItems: 'center', gap: 28 }}>
        <div style={{ position: 'relative', width: donutW, height: donutW, flex: 'none' }}>
          <svg width={donutW} height={donutW}>
            <g transform={`translate(${donutW / 2}, ${donutW / 2})`}>
              {widget.variant === 'segmented'
                ? // 분절: 원을 72칸으로 나누고 각 칸의 중심 각도가 속한 항목 색으로 칠한다(비율 그대로)
                  Array.from({ length: 72 }, (_, k) => {
                    const a0 = (k / 72) * Math.PI * 2;
                    const a1 = ((k + 0.72) / 72) * Math.PI * 2;
                    const mid = (a0 + a1) / 2;
                    const owner = arcs.findIndex((a) => mid >= a.startAngle && mid < a.endAngle);
                    const seg = arc<unknown>().innerRadius(inner).outerRadius(r).cornerRadius(1.5)({ startAngle: a0, endAngle: a1 } as never);
                    return <path key={k} d={seg ?? ''} fill={owner >= 0 ? colors[owner % colors.length] : theme.color.track} />;
                  })
                : widget.variant === 'multi'
                  ? // 다중 링: 항목마다 한 바퀴 = 합계 100%. 바깥 링부터 큰 항목
                    segs.map((sg, i) => {
                      const n = segs.length;
                      const band = (r - inner * 0.55) / n;
                      const ro = r - i * band;
                      const ri = ro - band * 0.72;
                      const full = arc<unknown>().innerRadius(ri).outerRadius(ro);
                      const val = arc<unknown>().innerRadius(ri).outerRadius(ro).cornerRadius(band);
                      return (
                        <g key={i}>
                          <path d={full({ startAngle: 0, endAngle: Math.PI * 2 } as never) ?? ''} fill={theme.color.track} />
                          <path d={val({ startAngle: 0, endAngle: (sg.value / total) * Math.PI * 2 } as never) ?? ''} fill={colors[i % colors.length]} />
                        </g>
                      );
                    })
                  : arcs.map((a, i) => <path key={i} d={gen(a) ?? ''} fill={colors[i % colors.length]} />)}
            </g>
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: widget.variant === 'multi' ? 'none' : 'grid', placeItems: 'center', textAlign: 'center', ...tabular }}>
            <div>
              <div style={{ fontSize: 13, color: theme.color.muted }}>합계</div>
              <div style={{ fontSize: Math.max(18, inner * 0.36), fontWeight: theme.numberWeight, color: theme.color.ink, letterSpacing: theme.numberTracking }}>
                {totalF.number}
                <span style={{ fontSize: Math.max(11, Math.max(18, inner * 0.36) * 0.5), marginLeft: 2 }}>{totalF.suffix}</span>
              </div>
            </div>
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          {legend(1, 12, 14, bodyW - donutW - 28)}
          {summary}
        </div>
      </div>
    </WidgetFrame>
  );
}
