import { EnergyTrack, LiquidReservoir, ParticleVessel } from './dimensional';
import { useId } from 'react';
import type { WidgetInstance } from '@/shared-types';
import { PAD, TITLE_H, WidgetFrame, densityOf, tabular, type WidgetRenderProps } from './shared';

/**
 * Progress — 같은 데이터(current/target)를 여러 디자인으로.
 *  track(가로 트랙) · steps(단계) · ring(원형 링) · big(큰 숫자) · liquid(액체)
 * 크기에 따라 compact는 핵심 값만, regular 이상은 남은 양·목표를 함께 보여준다.
 */
export function ProgressWidget(props: WidgetRenderProps<WidgetInstance<'progress'>>) {
  const v = props.widget.variant;
  if (v === 'energy') return <EnergyTrack {...props} />;
  if (v === 'reservoir') return <LiquidReservoir {...props} />;
  if (v === 'particles') return <ParticleVessel {...props} />;
  return <ProgressBase {...props} />;
}

function ProgressBase({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'progress'>>) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const density = densityOf(width, height);
  const valid = Number.isFinite(d.current) && Number.isFinite(d.target) && d.target > 0;
  const ratio = valid ? d.current / d.target : 0;
  const shown = Math.min(1, Math.max(0, ratio));
  const pct = valid ? (ratio * 100).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—';
  const pctText = valid ? `${pct}%` : '—';
  const remain = valid ? Math.max(0, d.target - d.current) : 0;
  const fmt = (n: number) => n.toLocaleString('ko-KR');
  const status = !valid ? '목표값을 0보다 크게 입력하세요' : ratio >= 1 ? (ratio > 1 ? `목표 초과 +${fmt(d.current - d.target)}${d.unitLabel}` : '완료') : `남은 ${fmt(remain)}${d.unitLabel}`;

  const head = (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, whiteSpace: 'nowrap', ...tabular }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, color: theme.color.ink }}>
        <span style={{ fontSize: Math.min(44, Math.max(26, bodyH * 0.36)), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking }}>{fmt(d.current)}</span>
        <span style={{ fontSize: 17, color: theme.color.muted }}>
          / {fmt(d.target)} {d.unitLabel}
        </span>
      </div>
      <span style={{ fontSize: 18, fontWeight: 650, color: ramp.ink }}>{pctText}</span>
    </div>
  );
  const foot =
    density === 'compact' ? null : (
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: theme.color.muted, whiteSpace: 'nowrap', ...tabular }}>
        <span>{status}</span>
        <span>목표 {fmt(d.target)}</span>
      </div>
    );
  const column = (children: React.ReactNode, justify: 'flex-end' | 'center' = 'flex-end') => (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: justify, gap: 12 }}>{children}</div>
    </WidgetFrame>
  );

  // ── 원형 링 ──
  if (widget.variant === 'ring') {
    const side = density === 'compact' ? Math.min(bodyH, bodyW) : Math.min(bodyH, bodyW * (bodyW > bodyH * 1.6 ? 0.45 : 1));
    const sw = Math.max(10, side * 0.1);
    const r = (side - sw) / 2;
    const C = 2 * Math.PI * r;
    const ring = (
      <div style={{ position: 'relative', width: side, height: side, flex: 'none' }}>
        <svg width={side} height={side} style={{ transform: 'rotate(-90deg)' }}>
          <circle cx={side / 2} cy={side / 2} r={r} fill="none" stroke={theme.color.track} strokeWidth={sw} />
          {shown > 0 ? <circle cx={side / 2} cy={side / 2} r={r} fill="none" stroke={ramp.solid} strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${C * shown} ${C}`} /> : null}
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', ...tabular }}>
          <div>
            <div style={{ fontSize: Math.max(20, side * 0.22), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>{pctText}</div>
            {side > 150 ? <div style={{ marginTop: 6, fontSize: 13, color: theme.color.muted }}>{`${fmt(d.current)} / ${fmt(d.target)}${d.unitLabel}`}</div> : null}
          </div>
        </div>
      </div>
    );
    const sideBySide = bodyW > bodyH * 1.6 && density !== 'compact';
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: sideBySide ? 'flex-start' : 'center', gap: 28 }}>
          {ring}
          {sideBySide ? (
            <div style={{ display: 'grid', gap: 10, minWidth: 0, ...tabular }}>
              <div style={{ fontSize: 15, color: theme.color.muted }}>진행</div>
              <div style={{ fontSize: 30, fontWeight: 650, color: theme.color.ink, letterSpacing: '-0.02em' }}>
                {fmt(d.current)}
                <span style={{ fontSize: 16, color: theme.color.muted, fontWeight: 500 }}> / {fmt(d.target)}{d.unitLabel}</span>
              </div>
              <div style={{ fontSize: 14, color: ratio >= 1 ? theme.color.positive : ramp.ink, fontWeight: 600 }}>{status}</div>
            </div>
          ) : null}
        </div>
      </WidgetFrame>
    );
  }

  // ── Segmented Radial: 원을 칸으로 나눠 진행한 칸만 채운다 (칸 수 = 목표가 40 이하 정수면 목표, 아니면 40) ──
  if (widget.variant === 'segradial') {
    const side = Math.min(bodyH, bodyW * (bodyW > bodyH * 1.6 && density !== 'compact' ? 0.45 : 1));
    const segTune = widget.style.tune?.segments;
    const N = segTune ? Math.max(6, Math.min(60, Math.round(segTune))) : valid && Number.isInteger(d.target) && d.target <= 40 && d.target >= 4 ? d.target : 40;
    const filled = valid && N === d.target && !segTune ? Math.min(N, d.current) : shown * N;
    const c = side / 2;
    const r1 = c - 2;
    const r0 = r1 * 0.74;
    const segA = (Math.PI * 2) / N;
    const gap = segA * (N > 24 ? 0.28 : 0.18);
    const seg = (i: number, part: number) => {
      const a0 = -Math.PI / 2 + i * segA + gap / 2;
      const a1 = a0 + (segA - gap) * part;
      const P = (a: number, r: number) => `${(c + Math.cos(a) * r).toFixed(2)} ${(c + Math.sin(a) * r).toFixed(2)}`;
      return `M${P(a0, r0)} L${P(a0, r1)} A${r1} ${r1} 0 0 1 ${P(a1, r1)} L${P(a1, r0)} A${r0} ${r0} 0 0 0 ${P(a0, r0)}Z`;
    };
    const ringEl = (
      <div style={{ position: 'relative', width: side, height: side, flex: 'none' }}>
        <svg width={side} height={side}>
          {Array.from({ length: N }, (_, i) => (
            <g key={i}>
              <path d={seg(i, 1)} fill={theme.color.track} />
              {filled - i > 0 ? <path d={seg(i, Math.min(1, filled - i))} fill={ramp.solid} /> : null}
            </g>
          ))}
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', ...tabular }}>
          <div>
            <div style={{ fontSize: Math.max(18, side * 0.2), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>{pctText}</div>
            {side > 150 ? <div style={{ marginTop: 6, fontSize: 12.5, color: theme.color.muted }}>{`${fmt(d.current)} / ${fmt(d.target)}${d.unitLabel}`}</div> : null}
          </div>
        </div>
      </div>
    );
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: side < bodyW * 0.6 ? 'flex-start' : 'center', gap: 28 }}>
          {ringEl}
          {side < bodyW * 0.6 ? (
            <div style={{ display: 'grid', gap: 8, ...tabular }}>
              <div style={{ fontSize: 14, color: theme.color.muted }}>{status}</div>
              <div style={{ fontSize: 13, color: theme.color.muted }}>한 칸 = {N === d.target ? `1${d.unitLabel}` : '2.5%'}</div>
            </div>
          ) : null}
        </div>
      </WidgetFrame>
    );
  }

  // ── Orbital Rings: 궤도(장식, 값 없음) 위를 도는 행성 = 진행 위치. 채운 호가 실제 비율 ──
  if (widget.variant === 'orbit') {
    const side = Math.min(bodyH, bodyW);
    const c = side / 2;
    const R = c - 10;
    const a = -Math.PI / 2 + shown * Math.PI * 2;
    const px = c + Math.cos(a) * R;
    const py = c + Math.sin(a) * R;
    const large = shown > 0.5 ? 1 : 0;
    const arcD = shown >= 0.999 ? '' : `M${c} ${c - R} A${R} ${R} 0 ${large} 1 ${px.toFixed(2)} ${py.toFixed(2)}`;
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 24 }}>
          <div style={{ position: 'relative', width: side, height: side, flex: 'none' }}>
            <svg width={side} height={side}>
              {[0.42, 0.62].map((k) => (
                <circle key={k} cx={c} cy={c} r={R * k} fill="none" stroke={theme.color.hairline} strokeDasharray="2 6" />
              ))}
              <circle cx={c} cy={c} r={R} fill="none" stroke={theme.color.track} strokeWidth={3} />
              {shown >= 0.999 ? <circle cx={c} cy={c} r={R} fill="none" stroke={ramp.solid} strokeWidth={3} /> : shown > 0 ? <path d={arcD} fill="none" stroke={ramp.solid} strokeWidth={3} strokeLinecap="round" /> : null}
              <circle cx={px} cy={py} r={Math.max(7, side * 0.045)} fill={ramp.solid} />
              <circle cx={px} cy={py} r={Math.max(12, side * 0.08)} fill={ramp.solid} opacity={0.18} />
            </svg>
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', ...tabular }}>
              <div>
                <div style={{ fontSize: Math.max(18, side * 0.17), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>{pctText}</div>
                {side > 160 ? <div style={{ marginTop: 6, fontSize: 12.5, color: theme.color.muted }}>{status}</div> : null}
              </div>
            </div>
          </div>
        </div>
      </WidgetFrame>
    );
  }

  // ── Dot Matrix: 100개의 점 중 진행률(%)만큼 채운다 ──
  if (widget.variant === 'dots') {
    const cols = bodyW > bodyH * 2.2 ? 25 : bodyW > bodyH * 1.2 ? 20 : 10;
    const rows = 100 / cols;
    const head = density === 'compact' ? 0 : 44;
    const cell = Math.min(bodyW / cols, (bodyH - head) / rows);
    const r = cell * 0.36;
    const n = Math.round(shown * 100);
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={<span style={tabular}>{pctText}</span>}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 8 }}>
          {head ? (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, ...tabular }}>
              <span style={{ fontSize: 30, fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink }}>{fmt(d.current)}</span>
              <span style={{ fontSize: 15, color: theme.color.muted }}>/ {fmt(d.target)} {d.unitLabel}</span>
            </div>
          ) : null}
          <svg width={cols * cell} height={rows * cell} aria-label={`100칸 중 ${n}칸`}>
            {Array.from({ length: 100 }, (_, i) => (
              <circle key={i} cx={(i % cols) * cell + cell / 2} cy={Math.floor(i / cols) * cell + cell / 2} r={r} fill={i < n ? ramp.solid : theme.color.track} />
            ))}
          </svg>
        </div>
      </WidgetFrame>
    );
  }

  // ── Waffle: 10×10 정사각 칸 (1칸 = 1%), 마지막 칸은 남은 비율만큼 가로로 채운다 ──
  if (widget.variant === 'waffle') {
    const headH = density === 'compact' ? 0 : 58;
    const side = bodyW > bodyH * 1.6 ? Math.min(bodyW * 0.5, bodyH) : Math.min(bodyW, bodyH - headH);
    const gap = Math.max(2, side * 0.018);
    const cell = (side - gap * 9) / 10;
    const filled = shown * 100;
    const wide = bodyW > bodyH * 1.6;
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: wide ? 'row-reverse' : 'column', justifyContent: wide ? 'space-between' : 'flex-end', alignItems: wide ? 'flex-end' : 'stretch', gap: 12 }}>
          {headH ? (
            <div style={{ display: 'grid', gap: 4, alignContent: 'end', ...tabular }}>
              <span style={{ fontSize: Math.min(48, Math.max(28, bodyH * 0.2)), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>{pctText}</span>
              <span style={{ fontSize: 14, color: theme.color.muted }}>
                {fmt(d.current)} / {fmt(d.target)} {d.unitLabel} · {status}
              </span>
            </div>
          ) : null}
          <svg width={side} height={side} aria-label={`100칸 중 ${filled.toFixed(1)}칸`}>
            {Array.from({ length: 100 }, (_, i) => {
              const cx = (i % 10) * (cell + gap);
              const cy = (9 - Math.floor(i / 10)) * (cell + gap);
              const part = Math.min(1, Math.max(0, filled - i));
              return (
                <g key={i}>
                  <rect x={cx} y={cy} width={cell} height={cell} rx={cell * 0.22} fill={theme.color.track} />
                  {part > 0 ? <rect x={cx} y={cy} width={cell * part} height={cell} rx={cell * 0.22} fill={ramp.solid} opacity={0.55 + 0.45 * (Math.floor(i / 10) / 9)} /> : null}
                </g>
              );
            })}
          </svg>
        </div>
      </WidgetFrame>
    );
  }

  // ── Minimal Line: 가는 선 하나와 위치 표시, 숫자는 작게 ──
  if (widget.variant === 'minimal') {
    return column(
      <>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', ...tabular }}>
          <span style={{ fontSize: Math.min(56, Math.max(26, bodyH * 0.34)), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink }}>{pctText}</span>
          {density === 'compact' ? null : <span style={{ fontSize: 13.5, color: theme.color.muted }}>{status}</span>}
        </div>
        <svg width={bodyW} height={18} aria-hidden>
          <line x1={0} x2={bodyW} y1={9} y2={9} stroke={theme.color.track} strokeWidth={2} />
          <line x1={0} x2={bodyW * shown} y1={9} y2={9} stroke={ramp.solid} strokeWidth={2} />
          <circle cx={Math.max(5, bodyW * shown)} cy={9} r={5} fill={theme.color.surface} stroke={ramp.solid} strokeWidth={2} />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <line key={t} x1={t * (bodyW - 1) + 0.5} x2={t * (bodyW - 1) + 0.5} y1={14} y2={18} stroke={theme.color.muted} strokeWidth={1} />
          ))}
        </svg>
      </>,
    );
  }

  // ── 반원 ── 진행 비율만큼 반원을 채운다
  if (widget.variant === 'semi') {
    const capH = density === 'compact' ? 0 : 26;
    const r = Math.max(36, Math.min(bodyW / 2 - 4, bodyH - capH - 8));
    const sw = Math.max(12, r * 0.2);
    const cx = bodyW / 2;
    const cy = r + 2;
    const rr = r - sw / 2;
    const pt = (p: number) => [cx + Math.cos(Math.PI + p * Math.PI) * rr, cy + Math.sin(Math.PI + p * Math.PI) * rr];
    const [x0, y0] = pt(0);
    const [x1, y1] = pt(1);
    const [xs, ys] = pt(shown);
    const bgArc = `M${x0.toFixed(2)} ${y0.toFixed(2)} A${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
    const fgArc = `M${x0.toFixed(2)} ${y0.toFixed(2)} A${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 1 ${xs.toFixed(2)} ${ys.toFixed(2)}`;
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <svg width={bodyW} height={cy + 4} style={{ position: 'absolute', left: 0, top: 0 }}>
          <path d={bgArc} fill="none" stroke={theme.color.track} strokeWidth={sw} strokeLinecap={theme.chart.barEnd === 'square' ? 'butt' : 'round'} />
          {shown > 0 ? <path d={fgArc} fill="none" stroke={ramp.solid} strokeWidth={sw} strokeLinecap={theme.chart.barEnd === 'square' ? 'butt' : 'round'} /> : null}
        </svg>
        <div style={{ position: 'absolute', left: 0, right: 0, top: cy - Math.max(26, r * 0.42), textAlign: 'center', ...tabular }}>
          <div style={{ fontSize: Math.max(22, Math.min(72, r * 0.42)), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>{pctText}</div>
        </div>
        {capH ? (
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: theme.color.muted, ...tabular }}>
            <span>{fmt(d.current)} / {fmt(d.target)}{d.unitLabel}</span>
            <span>{status}</span>
          </div>
        ) : null}
      </WidgetFrame>
    );
  }

  // ── 큰 숫자 ──
  if (widget.variant === 'big') {
    const size = Math.max(36, Math.min(bodyH * 0.6, bodyW / 4.2, 140));
    return column(
      <>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, lineHeight: 0.95, whiteSpace: 'nowrap', ...tabular }}>
          <span style={{ fontSize: size, fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink }}>{pct}</span>
          <span style={{ fontSize: size * 0.36, fontWeight: 600, color: ramp.ink }}>%</span>
        </div>
        <svg width={bodyW} height={6} aria-hidden>
          <rect x={0} y={0} width={bodyW} height={6} rx={3} fill={theme.color.track} />
          <rect x={0} y={0} width={Math.max(6, bodyW * shown)} height={6} rx={3} fill={ramp.solid} />
        </svg>
        {density === 'compact' ? null : (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: theme.color.muted, whiteSpace: 'nowrap', ...tabular }}>
            <span>
              {fmt(d.current)} / {fmt(d.target)}
              {d.unitLabel}
            </span>
            <span>{status}</span>
          </div>
        )}
      </>,
    );
  }

  // ── 액체 ── 출력 이미지에서도 똑같이 보이도록 정지된 물결 모양(애니메이션 없음)
  if (widget.variant === 'liquid') {
    const tall = bodyH > bodyW * 0.8;
    const cw = tall ? Math.min(bodyW, bodyH * 0.62) : Math.min(bodyW * 0.42, bodyH * 1.1);
    const chh = tall ? bodyH - (density === 'compact' ? 0 : 30) : bodyH;
    const level = chh * (1 - shown);
    const amp = Math.min(8, chh * 0.04);
    const wave = (phase: number) => {
      let p = `M0 ${level}`;
      const n = 6;
      for (let i = 1; i <= n; i++) {
        const x = (cw / n) * i;
        const y = level + Math.sin((i / n) * Math.PI * 2 + phase) * amp;
        p += ` Q${x - cw / n / 2} ${level + Math.sin(((i - 0.5) / n) * Math.PI * 2 + phase) * amp * 1.6} ${x} ${y}`;
      }
      return `${p} L${cw} ${chh} L0 ${chh} Z`;
    };
    const gid = `liq${uid}`;
    const cid = `liqc${uid}`;
    const tank = (
      <div style={{ position: 'relative', width: cw, height: chh, flex: 'none' }}>
        <svg width={cw} height={chh}>
          <defs>
            <clipPath id={cid}>
              <rect x={0} y={0} width={cw} height={chh} rx={Math.min(28, cw / 4)} />
            </clipPath>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={ramp.solid} stopOpacity={0.95} />
              <stop offset="1" stopColor={ramp.ink} stopOpacity={0.95} />
            </linearGradient>
          </defs>
          <g clipPath={`url(#${cid})`}>
            <rect x={0} y={0} width={cw} height={chh} fill={ramp.soft} />
            {shown > 0 ? <path d={wave(1.2)} fill={ramp.solid} opacity={0.35} /> : null}
            {shown > 0 ? <path d={wave(0)} fill={`url(#${gid})`} /> : null}
            <rect x={cw * 0.12} y={chh * 0.08} width={Math.max(4, cw * 0.06)} height={chh * 0.5} rx={3} fill="#fff" opacity={0.35} />
          </g>
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', ...tabular }}>
          <span style={{ fontSize: Math.max(20, Math.min(cw * 0.26, 56)), fontWeight: 700, letterSpacing: theme.numberTracking, color: shown > 0.55 ? '#fff' : theme.color.ink }}>{pctText}</span>
        </div>
      </div>
    );
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: tall ? 'column' : 'row', alignItems: tall ? 'center' : 'center', gap: tall ? 10 : 28 }}>
          {tank}
          {density === 'compact' ? null : tall ? (
            <div style={{ fontSize: 13.5, color: theme.color.muted, ...tabular }}>
              {fmt(d.current)} / {fmt(d.target)}
              {d.unitLabel}
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8, minWidth: 0, ...tabular }}>
              <div style={{ fontSize: 30, fontWeight: 650, color: theme.color.ink }}>
                {fmt(d.current)}
                <span style={{ fontSize: 16, color: theme.color.muted, fontWeight: 500 }}> / {fmt(d.target)}{d.unitLabel}</span>
              </div>
              <div style={{ fontSize: 14, color: ramp.ink, fontWeight: 600 }}>{status}</div>
            </div>
          )}
        </div>
      </WidgetFrame>
    );
  }

  if (widget.variant === 'steps' && valid) {
    // 목표가 40 이하 정수면 한 칸 = 1단위, 아니면 20칸 비례
    const exact = d.target <= 40 && Number.isInteger(d.target) && Number.isInteger(d.current);
    const segTune = widget.style.tune?.segments;
    const N = segTune ? Math.max(4, Math.min(48, Math.round(segTune))) : exact ? d.target : 20;
    const fillN = exact && !segTune ? d.current : shown * N;
    const gap = N > 24 ? 4 : 6;
    const sw = (bodyW - gap * (N - 1)) / N;
    const bh = density === 'expanded' ? Math.min(64, bodyH * 0.3) : 16;
    return column(
      <>
        {head}
        <svg width={bodyW} height={bh}>
          {Array.from({ length: N }, (_, i) => (
            <rect key={i} x={i * (sw + gap)} y={0} width={sw} height={bh} rx={Math.min(4, sw / 3)} fill={fillN - i >= 1 ? ramp.solid : fillN - i > 0 ? ramp.soft : theme.color.track} />
          ))}
        </svg>
        {foot}
      </>,
    );
  }

  const th = density === 'expanded' ? Math.min(40, bodyH * 0.16) : 14;
  return column(
    <>
      {head}
      <svg width={bodyW} height={th + 8}>
        <rect x={0} y={4} width={bodyW} height={th} rx={th / 2} fill={theme.color.track} />
        {shown > 0 ? <rect x={0} y={4} width={bodyW * shown} height={th} rx={Math.min(th / 2, (bodyW * shown) / 2)} fill={ramp.solid} /> : null}
        <line x1={bodyW - 1} x2={bodyW - 1} y1={0} y2={th + 8} stroke={theme.color.inkSoft} strokeWidth={2} />
      </svg>
      {foot}
    </>,
  );
}
