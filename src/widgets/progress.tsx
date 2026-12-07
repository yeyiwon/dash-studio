import type { WidgetInstance } from '@/shared-types';
import { PAD, TITLE_H, WidgetFrame, tabular, type WidgetRenderProps } from './shared';

export function ProgressWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'progress'>>) {
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const valid = Number.isFinite(d.current) && Number.isFinite(d.target) && d.target > 0;
  const ratio = valid ? d.current / d.target : 0;
  const shown = Math.min(1, Math.max(0, ratio));
  const pctText = valid ? `${(ratio * 100).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : '—';
  const remain = valid ? Math.max(0, d.target - d.current) : 0;
  const fmt = (n: number) => n.toLocaleString('ko-KR');

  const head = (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, ...tabular }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, color: theme.color.ink }}>
        <span style={{ fontSize: Math.min(44, Math.max(28, bodyH * 0.36)), fontWeight: 650, letterSpacing: '-0.03em' }}>{fmt(d.current)}</span>
        <span style={{ fontSize: 17, color: theme.color.muted }}>
          / {fmt(d.target)} {d.unitLabel}
        </span>
      </div>
      <span style={{ fontSize: 18, fontWeight: 650, color: ramp.ink }}>{pctText}</span>
    </div>
  );
  const foot = (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: theme.color.muted, ...tabular }}>
      <span>{!valid ? '목표값을 0보다 크게 입력하세요' : ratio >= 1 ? (ratio > 1 ? `목표 초과 +${fmt(d.current - d.target)}${d.unitLabel}` : '완료') : `남은 ${fmt(remain)}${d.unitLabel}`}</span>
      <span>목표 {fmt(d.target)}</span>
    </div>
  );

  if (widget.variant === 'steps' && valid && d.target <= 40 && Number.isInteger(d.target) && Number.isInteger(d.current)) {
    const N = d.target;
    const gap = N > 24 ? 4 : 6;
    const sw = (bodyW - gap * (N - 1)) / N;
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 12 }}>
          {head}
          <svg width={bodyW} height={16}>
            {Array.from({ length: N }, (_, i) => (
              <rect key={i} x={i * (sw + gap)} y={0} width={sw} height={16} rx={4} fill={i < d.current ? ramp.solid : theme.color.track} />
            ))}
          </svg>
          {foot}
        </div>
      </WidgetFrame>
    );
  }

  const th = 14;
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 12 }}>
        {head}
        <svg width={bodyW} height={th + 8}>
          <rect x={0} y={4} width={bodyW} height={th} rx={th / 2} fill={theme.color.track} />
          {shown > 0 ? <rect x={0} y={4} width={bodyW * shown} height={th} rx={Math.min(th / 2, (bodyW * shown) / 2)} fill={ramp.solid} /> : null}
          <line x1={bodyW - 1} x2={bodyW - 1} y1={0} y2={th + 8} stroke={theme.color.inkSoft} strokeWidth={2} />
        </svg>
        {foot}
      </div>
    </WidgetFrame>
  );
}
