import type { WidgetInstance } from '@/shared-types';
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

export function GaugeWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'gauge'>>) {
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const pct = clamp(Number.isFinite(d.percent) ? d.percent : 0, 0, 100);
  const over = d.percent > 100;
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const label = `${(Number.isFinite(d.percent) ? d.percent : 0).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

  if (widget.variant === 'blocks') {
    const N = 20;
    const gap = 5;
    const bw = (bodyW - gap * (N - 1)) / N;
    const bh = Math.min(64, Math.max(28, bodyH * 0.34));
    const filled = (pct / 100) * N; // 실수: 마지막 블록은 비율만큼 채운다
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', ...tabular }}>
            <span style={{ fontSize: Math.min(64, Math.max(34, bodyH * 0.3)), fontWeight: 650, letterSpacing: '-0.03em', color: theme.color.ink }}>{label}</span>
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

  // arc variant: 240° 분절형 원호
  const N = 24;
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
        <div style={{ fontSize: Math.max(24, r0 * 0.42), fontWeight: 650, letterSpacing: '-0.03em', color: theme.color.ink, lineHeight: 1.1 }}>{label}</div>
        {over ? <div style={{ fontSize: 13, color: theme.color.negative, fontWeight: 600, marginTop: 4 }}>100% 초과</div> : null}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, textAlign: 'center', fontSize: 14, color: theme.color.muted }}>{d.caption}</div>
    </WidgetFrame>
  );
}
