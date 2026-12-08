import type { WidgetInstance } from '@/shared-types';
import { RatioGauge } from './enterprise';
import { LuminousRing, PrecisionInstrument } from './dimensional';
import { PAD, TITLE_H, WidgetFrame, tabular, type WidgetRenderProps } from './shared';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 분절 하나를 각도 구간으로 그린다 (SVG arc path) */
function segPath(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  // 서버·클라이언트 부동소수점 차이로 인한 hydration 불일치를 막기 위해 소수 2자리로 고정
  const q = (n: number) => Math.round(n * 100) / 100;
  const p = (r: number, a: number) => [q(cx + r * Math.cos(a)), q(cy + r * Math.sin(a))] as const;
  const [x0, y0] = p(r1, a0);
  const [x1, y1] = p(r1, a1);
  const [x2, y2] = p(r0, a1);
  const [x3, y3] = p(r0, a0);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0} ${y0}A${q(r1)} ${q(r1)} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${q(r0)} ${q(r0)} 0 ${large} 0 ${x3} ${y3}Z`;
}

export function GaugeWidget(props: WidgetRenderProps<WidgetInstance<'gauge'>>) {
  if (props.widget.variant === 'ratio') return <RatioGauge {...props} />;
  if (props.widget.variant === 'luminous') return <LuminousRing {...props} />;
  if (props.widget.variant === 'instrument') return <PrecisionInstrument {...props} />;
  return <GaugeBase {...props} />;
}

function GaugeBase({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'gauge'>>) {
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const pct = clamp(Number.isFinite(d.percent) ? d.percent : 0, 0, 100);
  const over = d.percent > 100;
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const label = `${(Number.isFinite(d.percent) ? d.percent : 0).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

  const segTune = widget.style.tune?.segments;
  if (widget.variant === 'blocks') {
    const N = segTune ? Math.max(6, Math.min(48, Math.round(segTune))) : 20;
    const gap = 5;
    const bw = (bodyW - gap * (N - 1)) / N;
    const bh = Math.min(64, Math.max(28, bodyH * 0.34));
    const filled = (pct / 100) * N; // 실수: 마지막 블록은 비율만큼 채운다
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', ...tabular }}>
            <span style={{ fontSize: Math.min(64, Math.max(34, bodyH * 0.3)), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink }}>{label}</span>
            {over ? <span style={{ fontSize: 13, color: theme.color.negative, fontWeight: 600 }}>100% 초과</span> : null}
          </div>
          <svg width={bodyW} height={bh}>
            {Array.from({ length: N }, (_, i) => {
              const part = clamp(filled - i, 0, 1);
              const x = i * (bw + gap);
              return (
                <g key={i}>
                  <rect x={x} y={0} width={bw} height={bh} rx={3} fill={theme.color.track} />
                  {part > 0 ? <rect x={x} y={0} width={bw * part} height={bh} rx={3} fill={ramp.solid} /> : null}
                </g>
              );
            })}
          </svg>
          <div style={{ fontSize: 14, color: theme.color.muted, minHeight: 20 }}>{d.caption}</div>
        </div>
      </WidgetFrame>
    );
  }

  // precision: 정밀 눈금 링 — 100칸 눈금(1칸 = 1%), 경계 눈금은 남은 비율만큼만 길게. 10단위 큰 눈금과 숫자
  if (widget.variant === 'precision') {
    const N = 100;
    const sweep = Math.PI * 1.5;
    const start = Math.PI * 0.75;
    const capH = 24;
    const r1 = Math.max(40, Math.min(bodyW / 2 - 20, (bodyH - capH) / 1.72));
    const cx = bodyW / 2;
    const cy = r1 + 16;
    const len = Math.max(12, r1 * 0.2);
    const filled = (pct / 100) * N;
    const q = (n: number) => Math.round(n * 100) / 100;
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 0, ...tabular }}>
          {Array.from({ length: N + 1 }, (_, i) => {
            const a = start + (i / N) * sweep;
            const major = i % 10 === 0;
            const on = i < filled;
            const part = clamp(filled - i, 0, 1);
            const l = major ? len * 1.25 : len;
            const r0 = r1 - (on ? l : l * 0.55);
            return (
              <g key={i}>
                <line
                  x1={q(cx + Math.cos(a) * r1)}
                  y1={q(cy + Math.sin(a) * r1)}
                  x2={q(cx + Math.cos(a) * r0)}
                  y2={q(cy + Math.sin(a) * r0)}
                  stroke={on ? ramp.solid : theme.color.track}
                  strokeOpacity={on ? 0.35 + 0.65 * Math.max(part, i / N) : 1}
                  strokeWidth={major ? 2.4 : 1.6}
                  strokeLinecap="round"
                />
                {major && i % 50 === 0 ? (
                  <text x={q(cx + Math.cos(a) * (r1 + 12))} y={q(cy + Math.sin(a) * (r1 + 12) + 4)} textAnchor="middle" fontSize={11.5} fill={theme.color.muted}>
                    {i}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        <div style={{ position: 'absolute', left: 0, right: 0, top: cy - r1 * 0.32, textAlign: 'center', ...tabular }}>
          <div style={{ fontSize: Math.max(26, r1 * 0.46), fontWeight: Math.max(600, theme.numberWeight), letterSpacing: '-0.04em', color: theme.color.ink, lineHeight: 1 }}>{label}</div>
          <div style={{ fontSize: 14, color: over ? theme.color.negative : theme.color.muted, marginTop: 8, fontWeight: over ? 600 : 400 }}>{over ? '100% 초과' : `남은 ${(100 - pct).toFixed(1)}%p`}</div>
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, textAlign: 'center', fontSize: 14, color: theme.color.muted }}>{d.caption}</div>
      </WidgetFrame>
    );
  }

  // semi: 반원형 계기판 — 눈금 + 바늘
  if (widget.variant === 'semi') {
    const capH = 40;
    const r = Math.max(40, Math.min(bodyW / 2 - 8, bodyH - capH - 10));
    const cx = bodyW / 2;
    const cy = r + 6;
    const sw = Math.max(10, r * 0.14);
    const ang = (p: number) => Math.PI + (p / 100) * Math.PI; // 왼쪽(180°) → 오른쪽(360°)
    const pt = (a: number, rr: number) => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
    const arc = (p0: number, p1: number) => {
      const [x0, y0] = pt(ang(p0), r - sw / 2);
      const [x1, y1] = pt(ang(p1), r - sw / 2);
      return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${(r - sw / 2).toFixed(2)} ${(r - sw / 2).toFixed(2)} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
    };
    const [nx, ny] = pt(ang(pct), r * 0.72);
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <svg width={bodyW} height={cy + 14} style={{ position: 'absolute', left: 0, top: 0 }}>
          <path d={arc(0, 100)} fill="none" stroke={theme.color.track} strokeWidth={sw} strokeLinecap="round" />
          {pct > 0 ? <path d={arc(0, pct)} fill="none" stroke={ramp.solid} strokeWidth={sw} strokeLinecap="round" /> : null}
          {Array.from({ length: 11 }, (_, i) => {
            const a = ang(i * 10);
            const [x0, y0] = pt(a, r - sw - 6);
            const [x1, y1] = pt(a, r - sw - (i % 5 === 0 ? 18 : 11));
            return <line key={i} x1={x0.toFixed(2)} y1={y0.toFixed(2)} x2={x1.toFixed(2)} y2={y1.toFixed(2)} stroke={theme.color.muted} strokeWidth={i % 5 === 0 ? 2 : 1.2} strokeLinecap="round" />;
          })}
          <line x1={cx} y1={cy} x2={nx.toFixed(2)} y2={ny.toFixed(2)} stroke={theme.color.ink} strokeWidth={3.5} strokeLinecap="round" />
          <circle cx={cx} cy={cy} r={8} fill={theme.color.ink} />
          <circle cx={cx} cy={cy} r={3} fill={theme.color.surface} />
        </svg>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, display: 'flex', justifyContent: 'center', alignItems: 'baseline', gap: 10, ...tabular }}>
          <span style={{ fontSize: Math.max(22, Math.min(44, r * 0.3)), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink }}>{label}</span>
          <span style={{ fontSize: 14, color: over ? theme.color.negative : theme.color.muted }}>{over ? '100% 초과' : d.caption}</span>
        </div>
      </WidgetFrame>
    );
  }

  // arc variant: 240° 분절형 원호
  const N = segTune ? Math.max(6, Math.min(60, Math.round(segTune))) : 24;
  const sweep = (Math.PI * 4) / 3;
  const start = Math.PI / 2 + (Math.PI * 2 - sweep) / 2; // 아래쪽이 열린 원호
  const captionH = 22;
  const r1 = Math.max(36, Math.min(bodyW / 2 - 4, (bodyH - captionH) / (1 + Math.sin(Math.PI / 6)) - 4));
  const r0 = r1 * 0.76;
  const cx = bodyW / 2;
  const cy = r1 + 4;
  const segA = sweep / N;
  const gapA = segA * 0.22;
  const filled = (pct / 100) * N;
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <svg width={bodyW} height={bodyH} style={{ position: 'absolute', left: 0, top: 0 }}>
        {Array.from({ length: N }, (_, i) => {
          const a0 = start + i * segA + gapA / 2;
          const a1 = start + (i + 1) * segA - gapA / 2;
          const part = clamp(filled - i, 0, 1);
          return (
            <g key={i}>
              <path d={segPath(cx, cy, r0, r1, a0, a1)} fill={theme.color.track} />
              {part > 0 ? <path d={segPath(cx, cy, r0, r1, a0, a0 + (a1 - a0) * part)} fill={ramp.solid} /> : null}
            </g>
          );
        })}
      </svg>
      <div style={{ position: 'absolute', left: 0, right: 0, top: cy - r0 * 0.28, textAlign: 'center', ...tabular }}>
        <div style={{ fontSize: Math.max(24, r0 * 0.42), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1.1 }}>{label}</div>
        {over ? <div style={{ fontSize: 13, color: theme.color.negative, fontWeight: 600, marginTop: 4 }}>100% 초과</div> : null}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, textAlign: 'center', fontSize: 14, color: theme.color.muted }}>{d.caption}</div>
    </WidgetFrame>
  );
}
