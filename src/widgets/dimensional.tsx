'use client';
// Dimensional Graphic Collection — 평면 인터페이스 위의 입체적인 그래픽 요소.
// 모두 실제 데이터에 반응하는 SVG/Canvas 컴포넌트다(장식 이미지 없음). 지속 렌더링 없음: 값이 바뀔 때만 다시 그린다.
// 입체 표현(depth)은 같은 데이터·같은 모양에 대해 세 단계로 고른다.
//   flat    — 단색 면, 그림자·반사 없음 (업무 보고 기본)
//   soft    — 옅은 그라디언트와 안쪽 그림자로 살짝 도톰하게
//   optical — 유리 반사·제한적 발광(굵고 옅은 선을 겹쳐 그린다 → 화면과 출력이 같다)
import { useContext, useEffect, useMemo, useRef } from 'react';
import type { GraphicTune, WidgetInstance } from '@/shared-types';
import type { DashboardTheme } from '@/theme-engine';
import { OpticsScale } from '@/design-system/MaterialLayer';
import { formatValue, unitLabel } from './format';
import { DeltaChip } from './enterprise';
import { PAD, TITLE_H, WidgetFrame, tabular, type WidgetRenderProps } from './shared';

export type Depth = NonNullable<GraphicTune['depth']>;
export const DEPTHS: { id: Depth; label: string }[] = [
  { id: 'flat', label: 'Flat' },
  { id: 'soft', label: 'Soft Depth' },
  { id: 'optical', label: 'Optical' },
];
/** 입체 표현을 고를 수 있는 그래프 디자인 */
export const DIMENSIONAL: Partial<Record<WidgetInstance['type'], string[]>> = {
  gauge: ['luminous', 'instrument'],
  progress: ['energy', 'reservoir', 'particles'],
  kpi: ['dotmatrix'],
  bar: ['optical'],
  kpigroup: ['stack'],
};
export const supportsDepth = (w: WidgetInstance) => !!DIMENSIONAL[w.type]?.includes(w.variant);
export const depthOf = (w: WidgetInstance): Depth => w.style.tune?.depth ?? 'soft';

const q = (n: number) => Math.round(n * 100) / 100;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
function hex(c: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, t: number) {
  const x = hex(a);
  const y = hex(b);
  if (!x || !y) return a;
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}
const isDark = (theme: DashboardTheme) => {
  const c = hex(theme.color.ink);
  return !!c && (c[0] + c[1] + c[2]) / 3 > 160; // 글자가 밝으면 어두운 면
};
/** 원 위의 점 */
const pt = (cx: number, cy: number, r: number, a: number) => [q(cx + r * Math.cos(a)), q(cy + r * Math.sin(a))] as const;
function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const [x0, y0] = pt(cx, cy, r, a0);
  const [x1, y1] = pt(cx, cy, r, a1);
  return `M${x0} ${y0}A${q(r)} ${q(r)} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`;
}
const pctText = (v: number) => v.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
let uid = 0;
const useId = (p: string) => useMemo(() => `${p}${++uid}`, [p]);

/** 발광: 같은 선을 굵고 옅게 두 번 더 그린다 */
function Glow({ d, color, width, on }: { d: string; color: string; width: number; on: boolean }) {
  if (!on) return null;
  return (
    <>
      <path d={d} fill="none" stroke={color} strokeOpacity={0.1} strokeWidth={width * 2.6} strokeLinecap="round" />
      <path d={d} fill="none" stroke={color} strokeOpacity={0.18} strokeWidth={width * 1.7} strokeLinecap="round" />
    </>
  );
}

// ── Luminous Ring ────────────────────────────────────────────
export function LuminousRing({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'gauge'>>) {
  const d = widget.data;
  const depth = depthOf(widget);
  const ramp = theme.palette[widget.style.color];
  const gid = useId('lr');
  const v = Number.isFinite(d.percent) ? d.percent : 0;
  const pct = clamp(v, 0, 100);
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const size = Math.max(80, Math.min(bodyW, bodyH));
  const sw = Math.max(8, size * 0.075) * (widget.style.tune?.stroke ? widget.style.tune.stroke / 2.4 : 1);
  const r = size / 2 - sw * 1.4 - 10;
  const cx = size / 2;
  const cy = size / 2;
  const A0 = Math.PI * 0.75;
  const SPAN = Math.PI * 1.5;
  const a1 = A0 + SPAN * (pct / 100);
  const valD = arc(cx, cy, r, A0, Math.max(A0 + 0.0001, a1));
  const dark = isDark(theme);
  const ticks = Array.from({ length: 41 }, (_, i) => i);
  const [ex, ey] = pt(cx, cy, r, a1);
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
        <div style={{ position: 'relative', width: size, height: size }}>
          <svg width={size} height={size} aria-hidden>
            <defs>
              <linearGradient id={gid} x1="0" y1="1" x2="1" y2="0">
                <stop offset="0" stopColor={depth === 'flat' ? ramp.solid : mix(ramp.solid, '#FFFFFF', 0.45)} />
                <stop offset="1" stopColor={ramp.solid} />
              </linearGradient>
            </defs>
            {ticks.map((i) => {
              const a = A0 + (SPAN * i) / 40;
              const major = i % 10 === 0;
              const [x0, y0] = pt(cx, cy, r + sw * 0.9 + 3, a);
              const [x1, y1] = pt(cx, cy, r + sw * 0.9 + (major ? 11 : 6), a);
              const lit = i / 40 <= pct / 100;
              return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={lit && depth !== 'flat' ? ramp.solid : theme.color.muted} strokeOpacity={major ? 0.9 : 0.45} strokeWidth={major ? 1.6 : 1} strokeLinecap="round" />;
            })}
            <path d={arc(cx, cy, r, A0, A0 + SPAN)} fill="none" stroke={theme.color.track} strokeWidth={sw} strokeLinecap="round" />
            {depth !== 'flat' ? <path d={arc(cx, cy, r, A0, A0 + SPAN)} fill="none" stroke={dark ? '#000' : '#1a2040'} strokeOpacity={0.06} strokeWidth={sw * 0.45} strokeLinecap="round" transform={`translate(0 ${sw * 0.12})`} /> : null}
            {pct > 0 ? (
              <>
                <Glow d={valD} color={ramp.solid} width={sw} on={depth === 'optical'} />
                <path d={valD} fill="none" stroke={`url(#${gid})`} strokeWidth={sw} strokeLinecap="round" />
                {depth === 'optical' ? <path d={valD} fill="none" stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={sw * 0.18} strokeLinecap="round" transform={`translate(0 ${-sw * 0.18})`} /> : null}
                {depth !== 'flat' ? <circle cx={ex} cy={ey} r={sw * 0.22} fill="#FFFFFF" fillOpacity={0.95} /> : null}
              </>
            ) : null}
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', ...tabular }}>
            <div>
              <div style={{ fontSize: Math.max(26, r * 0.48), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>
                {pctText(v)}
                <span style={{ fontSize: '0.42em', color: theme.color.muted, marginLeft: 2, fontWeight: 500 }}>%</span>
              </div>
              {d.caption ? <div style={{ marginTop: 8, fontSize: Math.max(12, r * 0.1), color: theme.color.muted, maxWidth: r * 1.4 }}>{d.caption}</div> : null}
            </div>
          </div>
        </div>
      </div>
    </WidgetFrame>
  );
}

// ── Precision Instrument ──────────────────────────────────────
export function PrecisionInstrument({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'gauge'>>) {
  const d = widget.data;
  const depth = depthOf(widget);
  const ramp = theme.palette[widget.style.color];
  const fid = useId('pi');
  const v = Number.isFinite(d.percent) ? d.percent : 0;
  const pct = clamp(v, 0, 100);
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 46;
  const size = Math.max(90, Math.min(bodyW, bodyH * 1.25));
  const cx = size / 2;
  const r = size / 2 - 6;
  const cy = r + 6;
  const A0 = Math.PI * (5 / 6);
  const SPAN = Math.PI * (4 / 3);
  const ang = (p: number) => A0 + SPAN * (p / 100);
  const h = Math.min(size, cy + r * 0.62);
  const dark = isDark(theme);
  const na = ang(pct);
  const nl = r * 0.78;
  const [tx, ty] = pt(cx, cy, nl, na);
  const [bx1, by1] = pt(cx, cy, r * 0.07, na + Math.PI / 2);
  const [bx2, by2] = pt(cx, cy, r * 0.07, na - Math.PI / 2);
  const [tbx, tby] = pt(cx, cy, r * 0.16, na + Math.PI);
  const face = dark ? '#151821' : '#FFFFFF';
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <svg width={size} height={h} aria-hidden style={{ overflow: 'visible' }}>
          <defs>
            <radialGradient id={fid} cx="50%" cy="40%" r="70%">
              <stop offset="0" stopColor={face} />
              <stop offset="1" stopColor={depth === 'flat' ? face : mix(face.startsWith('#') ? face : '#FFFFFF', dark ? '#000000' : '#C9CEDA', 0.35)} />
            </radialGradient>
          </defs>
          {depth !== 'flat' ? <circle cx={cx} cy={cy} r={r} fill={`url(#${fid})`} stroke={theme.color.hairline} /> : <circle cx={cx} cy={cy} r={r} fill="none" stroke={theme.color.hairline} />}
          {/* 주의 구간 90~100 */}
          <path d={arc(cx, cy, r * 0.86, ang(90), ang(100))} fill="none" stroke={theme.color.negative} strokeOpacity={0.55} strokeWidth={r * 0.05} />
          <path d={arc(cx, cy, r * 0.86, ang(0), ang(pct) + 0.0001)} fill="none" stroke={ramp.solid} strokeOpacity={depth === 'flat' ? 0.9 : 0.75} strokeWidth={r * 0.05} />
          {Array.from({ length: 61 }, (_, i) => {
            const a = ang((i / 60) * 100);
            const major = i % 6 === 0;
            const [x0, y0] = pt(cx, cy, r * 0.93, a);
            const [x1, y1] = pt(cx, cy, r * (major ? 0.78 : 0.86), a);
            return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={theme.color.ink} strokeOpacity={major ? 0.85 : 0.35} strokeWidth={major ? 1.6 : 0.9} />;
          })}
          {Array.from({ length: 11 }, (_, i) => {
            const [x, y] = pt(cx, cy, r * 0.66, ang(i * 10));
            return (
              <text key={i} x={x} y={y + 4} textAnchor="middle" fontSize={Math.max(10, r * 0.085)} fill={theme.color.muted} style={tabular}>
                {i * 10}
              </text>
            );
          })}
          {depth !== 'flat' ? <polygon points={`${q(bx1 + 2)},${q(by1 + 3)} ${q(tx + 2)},${q(ty + 3)} ${q(bx2 + 2)},${q(by2 + 3)} ${q(tbx + 2)},${q(tby + 3)}`} fill="#000" fillOpacity={0.12} /> : null}
          <polygon points={`${bx1},${by1} ${tx},${ty} ${bx2},${by2} ${tbx},${tby}`} fill={ramp.solid} />
          <circle cx={cx} cy={cy} r={r * 0.085} fill={theme.color.ink} />
          <circle cx={cx} cy={cy} r={r * 0.035} fill={face} />
          {depth === 'optical' ? <path d={`M${q(cx - r * 0.82)} ${q(cy - r * 0.18)}A${q(r * 0.9)} ${q(r * 0.9)} 0 0 1 ${q(cx + r * 0.82)} ${q(cy - r * 0.18)}Q${q(cx)} ${q(cy - r * 0.48)} ${q(cx - r * 0.82)} ${q(cy - r * 0.18)}Z`} fill="#FFFFFF" fillOpacity={dark ? 0.06 : 0.38} /> : null}
        </svg>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, padding: '6px 14px', borderRadius: 10, background: depth === 'flat' ? 'transparent' : theme.color.track, ...tabular }}>
          <span style={{ fontSize: Math.max(22, size * 0.11), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink }}>{pctText(v)}%</span>
          {d.caption ? <span style={{ fontSize: 13, color: theme.color.muted }}>{d.caption}</span> : null}
        </div>
      </div>
    </WidgetFrame>
  );
}

// ── Energy Track ─────────────────────────────────────────────
function progressText(d: { current: number; target: number; unitLabel: string }) {
  const pct = d.target > 0 ? (d.current / d.target) * 100 : 0;
  return { pct, label: `${d.current.toLocaleString('ko-KR')}${d.unitLabel} / ${d.target.toLocaleString('ko-KR')}${d.unitLabel}` };
}

export function EnergyTrack({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'progress'>>) {
  const d = widget.data;
  const depth = depthOf(widget);
  const ramp = theme.palette[widget.style.color];
  const { pct, label } = progressText(d);
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const N = clamp(Math.round(widget.style.tune?.segments ?? 24), 8, 60);
  const th = clamp(bodyH * 0.3, 26, 56);
  const pad = th * 0.16;
  const gap = Math.max(2, th * 0.08);
  const sw = (bodyW - pad * 2 - gap * (N - 1)) / N;
  const lit = (clamp(pct, 0, 100) / 100) * N;
  const dark = isDark(theme);
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, ...tabular }}>
          <span style={{ fontSize: clamp(bodyH * 0.26, 30, 64), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>
            {pctText(pct)}
            <span style={{ fontSize: '0.42em', color: theme.color.muted, marginLeft: 2 }}>%</span>
          </span>
          <span style={{ fontSize: 14, color: theme.color.muted }}>{label}</span>
        </div>
        <svg width={bodyW} height={th} aria-hidden style={{ overflow: 'visible' }}>
          <rect x={0} y={0} width={bodyW} height={th} rx={th / 2} fill={depth === 'flat' ? 'none' : dark ? 'rgba(255,255,255,0.04)' : 'rgba(20,24,40,0.035)'} stroke={theme.color.hairline} />
          {Array.from({ length: N }, (_, i) => {
            const x = pad + i * (sw + gap);
            const on = clamp(lit - i, 0, 1);
            const head = on > 0 && i === Math.ceil(lit) - 1;
            const t = N > 1 ? i / (N - 1) : 1;
            const fill = depth === 'flat' ? ramp.solid : mix(ramp.solid, '#FFFFFF', 0.5 - 0.5 * t);
            const rr = Math.min(sw / 2, (th - pad * 2) / 2, 6);
            return (
              <g key={i}>
                <rect x={x} y={pad} width={sw} height={th - pad * 2} rx={rr} fill={theme.color.track} />
                {on > 0 ? (
                  <>
                    {depth === 'optical' ? <rect x={x - 2} y={pad - 2} width={sw * on + 4} height={th - pad * 2 + 4} rx={rr + 2} fill={ramp.solid} fillOpacity={head ? 0.32 : 0.12} /> : null}
                    <rect x={x} y={pad} width={sw * on} height={th - pad * 2} rx={rr} fill={fill} />
                    {depth !== 'flat' ? <rect x={x + 1} y={pad + 1.5} width={Math.max(0, sw * on - 2)} height={(th - pad * 2) * 0.32} rx={rr} fill="#FFFFFF" fillOpacity={0.35} /> : null}
                  </>
                ) : null}
              </g>
            );
          })}
          {depth === 'optical' ? <rect x={th * 0.4} y={1.5} width={bodyW - th * 0.8} height={th * 0.14} rx={th * 0.07} fill="#FFFFFF" fillOpacity={dark ? 0.08 : 0.5} /> : null}
        </svg>
      </div>
    </WidgetFrame>
  );
}

// ── Liquid Reservoir ─────────────────────────────────────────
export function LiquidReservoir({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'progress'>>) {
  const d = widget.data;
  const depth = depthOf(widget);
  const ramp = theme.palette[widget.style.color];
  const gid = useId('lq');
  const cid = useId('lc');
  const { pct, label } = progressText(d);
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const vh = Math.max(80, bodyH - 4);
  const vw = clamp(vh * 0.46, 48, bodyW * 0.42);
  const wall = Math.max(3, vw * 0.06);
  const level = clamp(pct, 0, 100) / 100;
  const innerTop = wall + vw * 0.12;
  const innerH = vh - innerTop - wall;
  const surface = innerTop + innerH * (1 - level);
  const amp = level > 0 && level < 1 ? Math.max(1.5, vw * 0.035) : 0;
  const waves = Array.from({ length: 25 }, (_, i) => {
    const x = (i / 24) * vw;
    return `${q(x)},${q(surface + Math.sin((i / 24) * Math.PI * 3 + 0.6) * amp)}`;
  });
  const liquid = `M0,${q(vh)} L${waves.join(' L')} L${q(vw)},${q(vh)} Z`;
  const dark = isDark(theme);
  const bubbles = depth === 'flat' || level < 0.12 ? [] : [0.3, 0.62, 0.45, 0.75].map((fx, i) => ({ x: vw * fx, y: surface + (vh - surface) * (0.35 + i * 0.15), r: Math.max(1.6, vw * (0.025 + (i % 2) * 0.012)) }));
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', gap: clamp(bodyW * 0.07, 16, 40) }}>
        <svg width={vw + 28} height={vh} aria-hidden style={{ flex: 'none', overflow: 'visible' }}>
          <defs>
            <clipPath id={cid}>
              <rect x={wall} y={wall} width={vw - wall * 2} height={vh - wall * 2} rx={(vw - wall * 2) / 2} />
            </clipPath>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={depth === 'flat' ? ramp.solid : mix(ramp.solid, '#FFFFFF', 0.35)} />
              <stop offset="1" stopColor={depth === 'flat' ? ramp.solid : mix(ramp.solid, '#000000', 0.12)} />
            </linearGradient>
          </defs>
          {/* 용기 */}
          <rect x={0} y={0} width={vw} height={vh} rx={vw / 2} fill={depth === 'flat' ? theme.color.track : dark ? 'rgba(255,255,255,0.05)' : 'rgba(225,231,242,0.55)'} stroke={depth === 'flat' ? 'none' : theme.color.hairline} strokeWidth={1.2} />
          <g clipPath={`url(#${cid})`}>
            <path d={liquid} fill={`url(#${gid})`} />
            {depth === 'optical' && amp ? <polyline points={waves.join(' ')} fill="none" stroke="#FFFFFF" strokeOpacity={0.75} strokeWidth={1.6} /> : null}
            {bubbles.map((b, i) => (
              <circle key={i} cx={b.x} cy={b.y} r={b.r} fill="none" stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={1} />
            ))}
          </g>
          {depth !== 'flat' ? (
            <>
              <rect x={vw * 0.16} y={vh * 0.1} width={vw * 0.1} height={vh * 0.62} rx={vw * 0.05} fill="#FFFFFF" fillOpacity={depth === 'optical' ? 0.55 : 0.28} />
              {depth === 'optical' ? <rect x={vw * 0.72} y={vh * 0.18} width={vw * 0.05} height={vh * 0.3} rx={vw * 0.025} fill="#FFFFFF" fillOpacity={0.35} /> : null}
              <rect x={0.6} y={0.6} width={vw - 1.2} height={vh - 1.2} rx={vw / 2} fill="none" stroke="#FFFFFF" strokeOpacity={dark ? 0.12 : 0.7} strokeWidth={1.2} />
            </>
          ) : null}
          {/* 눈금 */}
          {[0, 25, 50, 75, 100].map((m) => {
            const y = q(innerTop + innerH * (1 - m / 100));
            return (
              <g key={m}>
                <line x1={vw + 5} y1={y} x2={vw + (m % 50 === 0 ? 14 : 10)} y2={y} stroke={theme.color.muted} strokeWidth={1} />
                {m % 50 === 0 ? (
                  <text x={vw + 17} y={y + 4} fontSize={10} fill={theme.color.muted} style={tabular}>
                    {m}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        <div style={{ minWidth: 0, ...tabular }}>
          <div style={{ fontSize: clamp(bodyH * 0.24, 30, 72), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>
            {pctText(pct)}
            <span style={{ fontSize: '0.4em', color: theme.color.muted, marginLeft: 2 }}>%</span>
          </div>
          <div style={{ marginTop: 10, fontSize: 14, color: theme.color.inkSoft }}>{label}</div>
          <div style={{ marginTop: 4, fontSize: 13, color: theme.color.muted }}>
            {d.current < d.target ? `남은 ${(d.target - d.current).toLocaleString('ko-KR')}${d.unitLabel}` : '목표 달성'}
          </div>
        </div>
      </div>
    </WidgetFrame>
  );
}

// ── Particle Vessel (Canvas: 입자 수가 많아 SVG 대신) ─────────────────
export function ParticleVessel({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'progress'>>) {
  const d = widget.data;
  const depth = depthOf(widget);
  const ramp = theme.palette[widget.style.color];
  const ref = useRef<HTMLCanvasElement>(null);
  const exportScale = useContext(OpticsScale);
  const { pct, label } = progressText(d);
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const cw = Math.max(60, bodyW * 0.5);
  const ch = Math.max(60, bodyH);
  // 목표가 작으면 입자 하나 = 1단위, 크면 입자 수를 120개 안팎으로 묶는다
  const slots = d.target > 0 && d.target <= 160 && Number.isInteger(d.target) ? d.target : 120;
  const per = d.target > 0 ? d.target / slots : 1;
  const filled = clamp(Math.round(d.current / per), 0, slots);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.max(exportScale ?? 1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    c.width = Math.round(cw * dpr);
    c.height = Math.round(ch * dpr);
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);
    // 둥근 바닥 용기
    const vx = 4;
    const vy = 4;
    const vw2 = cw - 8;
    const vh2 = ch - 8;
    const rad = Math.min(vw2 / 2, vh2 * 0.3);
    const vessel = new Path2D();
    vessel.moveTo(vx, vy);
    vessel.lineTo(vx, vy + vh2 - rad);
    vessel.arcTo(vx, vy + vh2, vx + rad, vy + vh2, rad);
    vessel.lineTo(vx + vw2 - rad, vy + vh2);
    vessel.arcTo(vx + vw2, vy + vh2, vx + vw2, vy + vh2 - rad, rad);
    vessel.lineTo(vx + vw2, vy);
    if (depth !== 'flat') {
      g.fillStyle = isDark(theme) ? 'rgba(255,255,255,0.04)' : 'rgba(220,228,242,0.45)';
      g.fill(vessel);
    }
    g.strokeStyle = theme.color.hairline;
    g.lineWidth = 1.4;
    g.stroke(vessel);
    // 입자: 아래부터 육각 격자로 쌓고, 결정적인 흔들림을 준다
    const area = (vw2 - 12) * (vh2 - 12);
    const s = Math.sqrt(area / (slots * 1.15));
    const r = Math.max(1.5, s * 0.36);
    const cols = Math.max(1, Math.floor((vw2 - 12) / s));
    let n = 0;
    for (let row = 0; n < slots; row++) {
      for (let col = 0; col < cols && n < slots; col++, n++) {
        const jx = Math.sin(n * 12.9898) * s * 0.12;
        const jy = Math.cos(n * 78.233) * s * 0.1;
        const x = vx + 6 + s / 2 + col * s + (row % 2 ? s / 2 : 0) * (col < cols - 1 ? 1 : 0) + jx;
        const y = vy + vh2 - 6 - s / 2 - row * s * 0.88 + jy;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        if (n < filled) {
          if (depth === 'optical') {
            g.fillStyle = ramp.solid;
            g.globalAlpha = 0.18;
            g.beginPath();
            g.arc(x, y, r * 1.7, 0, Math.PI * 2);
            g.fill();
            g.globalAlpha = 1;
            g.beginPath();
            g.arc(x, y, r, 0, Math.PI * 2);
          }
          if (depth === 'flat') g.fillStyle = ramp.solid;
          else {
            const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
            gr.addColorStop(0, mix(ramp.solid, '#FFFFFF', 0.55));
            gr.addColorStop(1, ramp.solid);
            g.fillStyle = gr;
          }
          g.fill();
        } else {
          g.strokeStyle = theme.color.muted;
          g.globalAlpha = 0.35;
          g.lineWidth = 1;
          g.stroke();
          g.globalAlpha = 1;
        }
      }
    }
    c.dataset.rendered = '1';
  }, [cw, ch, slots, filled, depth, ramp.solid, theme, exportScale]);
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', gap: clamp(bodyW * 0.06, 14, 36) }}>
        <canvas ref={ref} style={{ width: cw, height: ch, flex: 'none' }} aria-hidden data-particles={filled} />
        <div style={{ minWidth: 0, ...tabular }}>
          <div style={{ fontSize: clamp(bodyH * 0.22, 28, 64), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>
            {pctText(pct)}
            <span style={{ fontSize: '0.4em', color: theme.color.muted, marginLeft: 2 }}>%</span>
          </div>
          <div style={{ marginTop: 10, fontSize: 14, color: theme.color.inkSoft }}>{label}</div>
          <div style={{ marginTop: 4, fontSize: 12.5, color: theme.color.muted }}>점 하나 = {per === 1 ? `1${d.unitLabel}` : `${per.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}${d.unitLabel}`}</div>
        </div>
      </div>
    </WidgetFrame>
  );
}

// ── Dot Matrix Display ───────────────────────────────────────
// 5×7 도트 글꼴 (숫자와 기호만). 한글 단위는 일반 글자로 옆에 둔다
const GLYPH: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '.': ['0', '0', '0', '0', '0', '0', '1'],
  ',': ['0', '0', '0', '0', '0', '1', '1'],
  '-': ['000', '000', '000', '111', '000', '000', '000'],
  '+': ['000', '000', '010', '111', '010', '000', '000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  ' ': ['00', '00', '00', '00', '00', '00', '00'],
};

export function DotMatrixKpi({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'kpi'>>) {
  const d = widget.data;
  const depth = depthOf(widget);
  const ramp = theme.palette[widget.style.color];
  const value = d.value ?? NaN;
  const f = formatValue(value, d.kind, widget.style.currencyUnit, d.countSuffix);
  const text = [...`${f.number}`].filter((ch) => GLYPH[ch]);
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const cols = text.reduce((a, ch) => a + GLYPH[ch][0].length + 1, -1);
  const suffixW = f.suffix ? Math.min(90, bodyW * 0.18) : 0;
  const prefixW = f.prefix ? Math.min(40, bodyW * 0.08) : 0;
  const pitch = Math.max(3, Math.min((bodyW - suffixW - prefixW - 8) / Math.max(1, cols), (bodyH - 56) / 7, 22));
  const r = pitch * 0.4;
  const dark = isDark(theme);
  const off = dark ? 'rgba(255,255,255,0.06)' : 'rgba(20,24,40,0.055)';
  const on = depth === 'flat' ? theme.color.ink : ramp.solid;
  let cx = 0;
  const dots: { x: number; y: number; lit: boolean }[] = [];
  text.forEach((ch) => {
    const g = GLYPH[ch];
    g.forEach((row, y) => [...row].forEach((b, x) => dots.push({ x: (cx + x) * pitch + pitch / 2, y: y * pitch + pitch / 2, lit: b === '1' })));
    cx += g[0].length + 1;
  });
  const w = Math.max(1, cols) * pitch;
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }} aria-label={`${f.prefix}${f.number}${f.suffix}`} role="img">
          {f.prefix ? <span style={{ fontSize: pitch * 2.2, color: theme.color.muted, lineHeight: 1, paddingBottom: 2 }}>{f.prefix}</span> : null}
          <svg width={w} height={pitch * 7} aria-hidden style={{ overflow: 'visible' }}>
            {dots.map((p, i) =>
              p.lit ? (
                <g key={i}>
                  {depth === 'optical' ? <circle cx={q(p.x)} cy={q(p.y)} r={q(r * 1.45)} fill={on} fillOpacity={0.14} /> : null}
                  <circle cx={q(p.x)} cy={q(p.y)} r={q(r)} fill={on} />
                  {depth !== 'flat' ? <circle cx={q(p.x - r * 0.3)} cy={q(p.y - r * 0.3)} r={q(r * 0.32)} fill="#FFFFFF" fillOpacity={0.55} /> : null}
                </g>
              ) : (
                <circle key={i} cx={q(p.x)} cy={q(p.y)} r={q(r * 0.82)} fill={off} />
              ),
            )}
          </svg>
          {f.suffix ? <span style={{ fontSize: Math.max(14, pitch * 2.4), color: theme.color.inkSoft, fontWeight: 600, lineHeight: 1, paddingBottom: 2 }}>{f.suffix}</span> : null}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 24 }}>
          {d.previous !== null ? <DeltaChip theme={theme} value={value} previous={d.previous} kind={d.kind} polarity={d.polarity ?? 'up-good'} label="이전 대비" small /> : null}
          <span style={{ fontSize: 12.5, color: theme.color.muted }}>단위 {unitLabel(d.kind, widget.style.currencyUnit, d.countSuffix)}</span>
        </div>
      </div>
    </WidgetFrame>
  );
}

// ── Optical Bars ─────────────────────────────────────────────
export function OpticalBars({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'bar'>>) {
  const d = widget.data;
  const depth = depthOf(widget);
  const ramp = theme.palette[widget.style.color];
  const gid = useId('ob');
  const series = d.series.filter((s) => Number.isFinite(s.value));
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const max = Math.max(1, ...series.map((s) => s.value));
  const n = Math.max(1, series.length);
  const labelH = 22;
  const valH = 20;
  const th = bodyH - labelH - valH - 6;
  const slot = bodyW / n;
  const tw = clamp(slot * (1 - (widget.style.tune?.barGap ?? 0.42)), 10, 64);
  const dark = isDark(theme);
  const last = series.length - 1;
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={`단위 ${unitLabel(d.kind, widget.style.currencyUnit, d.countSuffix)}`}>
      <svg width={bodyW} height={bodyH} aria-hidden style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={mix(ramp.solid, '#FFFFFF', 0.35)} />
            <stop offset="1" stopColor={ramp.solid} />
          </linearGradient>
        </defs>
        {series.map((s, i) => {
          const x = i * slot + (slot - tw) / 2;
          const top = valH;
          const fh = Math.max(tw * 0.5, (s.value / max) * th);
          const fy = top + th - fh;
          const cur = i === last;
          const f = formatValue(s.value, d.kind, widget.style.currencyUnit, d.countSuffix);
          const fill = depth === 'flat' ? (cur ? ramp.solid : mix(ramp.solid, dark ? '#000000' : '#FFFFFF', 0.45)) : cur ? `url(#${gid})` : mix(ramp.solid, dark ? '#000000' : '#FFFFFF', 0.5);
          return (
            <g key={i}>
              {depth !== 'flat' ? <rect x={x} y={top} width={tw} height={th} rx={tw / 2} fill={dark ? 'rgba(255,255,255,0.05)' : 'rgba(215,222,236,0.5)'} stroke={depth === 'optical' ? (dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.9)') : 'none'} /> : null}
              {depth === 'optical' && cur ? <rect x={x - 4} y={fy - 4} width={tw + 8} height={fh + 8} rx={tw / 2 + 4} fill={ramp.solid} fillOpacity={0.14} /> : null}
              <rect x={x} y={fy} width={tw} height={fh} rx={tw / 2} fill={fill} />
              {depth !== 'flat' ? <rect x={x + tw * 0.18} y={fy + tw * 0.25} width={tw * 0.16} height={Math.max(0, fh - tw * 0.5)} rx={tw * 0.08} fill="#FFFFFF" fillOpacity={depth === 'optical' ? 0.5 : 0.25} /> : null}
              {depth === 'optical' ? <rect x={x + 2} y={top + 2} width={tw - 4} height={Math.min(th * 0.18, Math.max(0, fy - top))} rx={(tw - 4) / 2} fill="#FFFFFF" fillOpacity={dark ? 0.06 : 0.45} /> : null}
              <text x={x + tw / 2} y={fy - 7} textAnchor="middle" fontSize={12} fontWeight={cur ? 700 : 500} fill={cur ? theme.color.ink : theme.color.muted} style={tabular}>
                {f.number}
              </text>
              <text x={x + tw / 2} y={bodyH - 4} textAnchor="middle" fontSize={12} fill={cur ? theme.color.ink : theme.color.muted} fontWeight={cur ? 650 : 400}>
                {s.label}
              </text>
            </g>
          );
        })}
      </svg>
    </WidgetFrame>
  );
}

// ── Layered Stack (KPI Summary) ───────────────────────────────
export function LayeredStack({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'kpigroup'>>) {
  const items = widget.data.items;
  const depth = depthOf(widget);
  const ramp = theme.palette[widget.style.color];
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const back = items.slice(1, 4);
  const step = clamp(bodyH * 0.14, 24, 32);
  const frontH = bodyH - step * back.length - 4;
  const dark = isDark(theme);
  const card = dark ? '#1A1D27' : '#FFFFFF';
  const shadow = depth === 'flat' ? 'none' : depth === 'soft' ? '0 6px 16px -10px rgba(20,28,60,0.45)' : '0 14px 30px -14px rgba(20,28,60,0.55), inset 0 1px 0 rgba(255,255,255,0.9)';
  const first = items[0];
  if (!first) return <WidgetFrame theme={theme} title={widget.title}>{null}</WidgetFrame>;
  const f = formatValue(first.value, first.kind, widget.style.currencyUnit, first.countSuffix);
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0 }}>
        {back
          .map((it, i) => ({ it, i }))
          .map(({ it, i }) => {
            const k = back.length - i; // 뒤로 갈수록 작고 위
            const inset = k * clamp(bodyW * 0.035, 8, 22);
            const fb = formatValue(it.value, it.kind, widget.style.currencyUnit, it.countSuffix);
            return (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  left: inset,
                  right: inset,
                  top: (back.length - k) * step,
                  height: frontH,
                  borderRadius: theme.radius.inner + 4,
                  background: depth === 'flat' ? mix(card.startsWith('#') ? card : '#FFFFFF', dark ? '#FFFFFF' : '#1A2040', 0.04 * k) : card,
                  border: `1px solid ${theme.color.hairline}`,
                  boxShadow: shadow,
                  opacity: 1 - k * 0.06,
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: `${Math.round((step - 14) / 2)}px 16px`,
                  fontSize: 12,
                  lineHeight: '14px',
                  color: theme.color.muted,
                  ...tabular,
                }}
              >
                <span>{it.label}</span>
                <b style={{ color: theme.color.inkSoft, fontWeight: 650 }}>
                  {fb.prefix}
                  {fb.number}
                  {fb.suffix}
                </b>
              </div>
            );
          })}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: frontH,
            borderRadius: theme.radius.inner + 4,
            background: depth === 'optical' ? `linear-gradient(160deg, ${card}, ${mix(ramp.solid, card.startsWith('#') ? card : '#FFFFFF', 0.86)})` : card,
            border: `1px solid ${theme.color.hairline}`,
            boxShadow: shadow,
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            ...tabular,
          }}
        >
          <span style={{ fontSize: 13.5, color: theme.color.inkSoft, fontWeight: 600 }}>{first.label}</span>
          <div>
            <div style={{ fontSize: clamp(frontH * 0.3, 26, 60), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>
              <span style={{ fontSize: '0.5em', color: theme.color.muted, marginRight: 2 }}>{f.prefix}</span>
              {f.number}
              <span style={{ fontSize: '0.45em', marginLeft: 2 }}>{f.suffix}</span>
            </div>
            <div style={{ marginTop: 10 }}>
              <DeltaChip theme={theme} value={first.value} previous={first.previous} kind={first.kind} polarity={first.polarity} label="전월 대비" small />
            </div>
          </div>
          {depth === 'optical' ? <div style={{ position: 'absolute', left: 1, right: 1, top: 1, height: '38%', borderRadius: `${theme.radius.inner + 3}px ${theme.radius.inner + 3}px 40% 40% / ${theme.radius.inner + 3}px ${theme.radius.inner + 3}px 18px 18px`, background: 'linear-gradient(180deg, rgba(255,255,255,0.55), rgba(255,255,255,0))', pointerEvents: 'none' }} /> : null}
        </div>
      </div>
    </WidgetFrame>
  );
}
