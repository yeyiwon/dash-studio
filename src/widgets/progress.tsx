import type { WidgetInstance } from '@/shared-types';
import { PAD, TITLE_H, WidgetFrame, densityOf, tabular, type WidgetRenderProps } from './shared';

/**
 * Progress — 같은 데이터(current/target)를 여러 디자인으로.
 *  track(가로 트랙) · steps(단계) · ring(원형 링) · big(큰 숫자) · liquid(액체)
 * 크기에 따라 compact는 핵심 값만, regular 이상은 남은 양·목표를 함께 보여준다.
 */
export function ProgressWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'progress'>>) {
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
        <span style={{ fontSize: Math.min(44, Math.max(26, bodyH * 0.36)), fontWeight: theme.numberWeight, letterSpacing: '-0.03em' }}>{fmt(d.current)}</span>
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
            <div style={{ fontSize: Math.max(20, side * 0.22), fontWeight: theme.numberWeight, letterSpacing: '-0.03em', color: theme.color.ink, lineHeight: 1 }}>{pctText}</div>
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

  // ── 큰 숫자 ──
  if (widget.variant === 'big') {
    const size = Math.max(36, Math.min(bodyH * 0.6, bodyW / 4.2, 140));
    return column(
      <>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, lineHeight: 0.95, whiteSpace: 'nowrap', ...tabular }}>
          <span style={{ fontSize: size, fontWeight: theme.numberWeight, letterSpacing: '-0.05em', color: theme.color.ink }}>{pct}</span>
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
    const gid = `liq-${widget.id}`;
    const cid = `liqc-${widget.id}`;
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
          <span style={{ fontSize: Math.max(20, Math.min(cw * 0.26, 56)), fontWeight: 700, letterSpacing: '-0.03em', color: shown > 0.55 ? '#fff' : theme.color.ink }}>{pctText}</span>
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

  if (widget.variant === 'steps' && valid && d.target <= 40 && Number.isInteger(d.target) && Number.isInteger(d.current)) {
    const N = d.target;
    const gap = N > 24 ? 4 : 6;
    const sw = (bodyW - gap * (N - 1)) / N;
    const bh = density === 'expanded' ? Math.min(64, bodyH * 0.3) : 16;
    return column(
      <>
        {head}
        <svg width={bodyW} height={bh}>
          {Array.from({ length: N }, (_, i) => (
            <rect key={i} x={i * (sw + gap)} y={0} width={sw} height={bh} rx={Math.min(4, sw / 3)} fill={i < d.current ? ramp.solid : theme.color.track} />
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
