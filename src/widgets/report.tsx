// 보고용 비교 위젯 — 범용 구조(항목·실적·계획). 재무 전용이 아니며 목표·예산·전월·전년 어느 비교에도 쓴다.
import type { WidgetInstance } from '@/shared-types';
import type { DashboardTheme } from '@/theme-engine';
import { formatShort } from './format';
import { EmptyState, PAD, TITLE_H, WidgetFrame, tabular, type WidgetRenderProps } from './shared';

export const WARN = '#C7891A';

export type VarianceStatus = 'good' | 'warn' | 'bad' | 'none';
export interface VarianceRow {
  label: string;
  actual: number | null;
  plan: number | null;
  /** 실적 − 계획 */
  diff: number | null;
  /** 차이율 (%) — 계획이 0이거나 없으면 null */
  diffPct: number | null;
  /** 달성률 (%) — 계획이 양수일 때만 */
  rate: number | null;
  status: VarianceStatus;
}

/**
 * 차이 분석. 계산 규칙:
 *  diff = actual − plan, diffPct = diff / |plan| × 100 (plan ≠ 0), rate = actual / plan × 100 (plan > 0)
 *  증가가 좋은 지표: diff ≥ 0 → 달성, −tolerance% 이내 → 주의, 그 밖 → 미달
 *  감소가 좋은 지표(비용): diff ≤ 0 → 예산 내, +tolerance% 이내 → 주의, 그 밖 → 초과
 * 값이 없으면 계산하지 않는다 (임의 값 없음).
 */
export function varianceRows(items: { label: string; actual: number | null; plan: number | null }[], polarity: 'up-good' | 'down-good', tolerance = 5): VarianceRow[] {
  return items.map((it) => {
    const a = typeof it.actual === 'number' && Number.isFinite(it.actual) ? it.actual : null;
    const p = typeof it.plan === 'number' && Number.isFinite(it.plan) ? it.plan : null;
    if (a === null || p === null) return { label: it.label, actual: a, plan: p, diff: null, diffPct: null, rate: null, status: 'none' };
    const diff = a - p;
    const diffPct = p !== 0 ? (diff / Math.abs(p)) * 100 : null;
    const rate = p > 0 ? (a / p) * 100 : null;
    const signed = polarity === 'up-good' ? diff : -diff; // 양수 = 좋은 방향
    const pct = diffPct === null ? null : polarity === 'up-good' ? diffPct : -diffPct;
    const status: VarianceStatus = signed >= 0 ? 'good' : pct !== null && pct >= -tolerance ? 'warn' : 'bad';
    return { label: it.label, actual: a, plan: p, diff, diffPct, rate, status };
  });
}

export function statusWord(s: VarianceStatus, polarity: 'up-good' | 'down-good') {
  if (s === 'none') return '—';
  if (polarity === 'down-good') return s === 'good' ? '예산 내' : s === 'warn' ? '주의' : '초과';
  return s === 'good' ? '달성' : s === 'warn' ? '주의' : '미달';
}
const statusColor = (theme: DashboardTheme, s: VarianceStatus) => (s === 'good' ? theme.color.positive : s === 'warn' ? WARN : s === 'bad' ? theme.color.negative : theme.color.muted);

/** 상태 표시: 모양(원·삼각형·마름모)과 글자를 함께 써서 색에만 의존하지 않는다 */
function StatusMark({ s, theme, size = 10 }: { s: VarianceStatus; theme: DashboardTheme; size?: number }) {
  const c = statusColor(theme, s);
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden style={{ flex: 'none' }}>
      {s === 'good' ? <circle cx="5" cy="5" r="4.2" fill={c} /> : s === 'warn' ? <path d="M5 0.6L9.6 9.2H0.4Z" fill={c} /> : s === 'bad' ? <path d="M5 0.4L9.6 5L5 9.6L0.4 5Z" fill={c} /> : <circle cx="5" cy="5" r="3.6" fill="none" stroke={c} />}
    </svg>
  );
}

const pctText = (v: number | null, digits = 1) => (v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('ko-KR', { maximumFractionDigits: digits, minimumFractionDigits: digits })}%`);

export function VarianceWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'variance'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const ramp = theme.palette[widget.style.color];
  const rows = varianceRows(d.items, d.polarity);
  const fmt = (v: number | null) => (v === null ? '—' : formatShort(v, d.kind, unit, d.countSuffix));
  const signed = (v: number | null) => (v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatShort(Math.abs(v), d.kind, unit, d.countSuffix)}`);
  const plan = d.planLabel || '계획';
  if (!rows.length) {
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <EmptyState theme={theme} text="항목이 없습니다" />
      </WidgetFrame>
    );
  }
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 8;
  const aside = `${plan} 대비`;

  // ── 요약표 (재무 요약표 등) ──
  if (widget.variant === 'table') {
    const narrow = bodyW < 520;
    const rowH = Math.max(30, Math.min(44, bodyH / (rows.length + 1)));
    const fits = Math.max(1, Math.floor(bodyH / rowH) - 1);
    const shown = rows.slice(0, fits);
    const th = (t: string, left = false) => (
      <th style={{ textAlign: left ? 'left' : 'right', color: theme.color.muted, fontWeight: 600, fontSize: '0.86em', padding: '0 10px', borderBottom: `1.5px solid ${theme.color.hairline}`, whiteSpace: 'nowrap' }}>{t}</th>
    );
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={rows.length > shown.length ? `+${rows.length - shown.length}행` : aside}>
        <table style={{ position: 'absolute', top: 8, left: 0, width: '100%', borderCollapse: 'collapse', fontSize: Math.min(15, rowH * 0.38), ...tabular }}>
          <thead>
            <tr style={{ height: rowH }}>
              {th('항목', true)}
              {th('실적')}
              {th(plan)}
              {th('차이')}
              {!narrow ? th(d.polarity === 'down-good' ? '집행률' : '달성률') : null}
              {th('상태')}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={i} style={{ height: rowH, borderBottom: `1px solid ${theme.color.hairline}` }}>
                <td style={{ padding: '0 10px', fontWeight: 600, color: theme.color.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 0, width: '28%' }}>{r.label}</td>
                <td style={{ padding: '0 10px', textAlign: 'right', color: theme.color.ink, fontWeight: 600 }}>{fmt(r.actual)}</td>
                <td style={{ padding: '0 10px', textAlign: 'right', color: theme.color.inkSoft }}>{fmt(r.plan)}</td>
                <td style={{ padding: '0 10px', textAlign: 'right', color: statusColor(theme, r.status), fontWeight: 600, whiteSpace: 'nowrap' }}>
                  {signed(r.diff)}
                  {narrow ? null : <span style={{ fontWeight: 450, marginLeft: 6, fontSize: '0.88em' }}>{pctText(r.diffPct)}</span>}
                </td>
                {!narrow ? <td style={{ padding: '0 10px', textAlign: 'right', color: theme.color.inkSoft }}>{r.rate === null ? '—' : `${r.rate.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}%`}</td> : null}
                <td style={{ padding: '0 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: statusColor(theme, r.status), fontWeight: 600, fontSize: '0.9em' }}>
                    <StatusMark s={r.status} theme={theme} />
                    {statusWord(r.status, d.polarity)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </WidgetFrame>
    );
  }

  // ── 차이 막대: 계획 대비 차이율, 0 기준선에서 좌우로 ──
  if (widget.variant === 'diverging') {
    const valid = rows.filter((r) => r.diffPct !== null);
    const maxAbs = Math.max(5, ...valid.map((r) => Math.abs(r.diffPct!)));
    const rowH = Math.min(44, bodyH / rows.length);
    const labelW = Math.min(140, bodyW * 0.28);
    const valueW = 64;
    const half = (bodyW - labelW - valueW) / 2;
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={`${aside} 차이율`}>
        <svg width={bodyW} height={rowH * rows.length + 8} style={{ position: 'absolute', top: 8, left: 0, overflow: 'visible', ...tabular }}>
          <line x1={labelW + half} x2={labelW + half} y1={0} y2={rowH * rows.length} stroke={theme.color.inkSoft} strokeWidth={1.2} />
          {rows.map((r, i) => {
            const y = i * rowH;
            const w = r.diffPct === null ? 0 : (Math.abs(r.diffPct) / maxAbs) * half;
            const neg = (r.diffPct ?? 0) < 0;
            const c = statusColor(theme, r.status);
            const bh = Math.min(18, rowH * 0.46);
            return (
              <g key={i}>
                <text x={0} y={y + rowH / 2} dominantBaseline="middle" fontSize={Math.min(15, rowH * 0.36)} fill={theme.color.ink} fontWeight={550}>
                  {r.label.length > 10 ? `${r.label.slice(0, 9)}…` : r.label}
                </text>
                {r.diffPct === null ? (
                  <text x={labelW + half + 8} y={y + rowH / 2} dominantBaseline="middle" fontSize={13} fill={theme.color.muted}>
                    값 없음
                  </text>
                ) : (
                  <rect x={neg ? labelW + half - w : labelW + half} y={y + (rowH - bh) / 2} width={Math.max(1, w)} height={bh} rx={Math.min(4, bh / 2)} fill={c} opacity={0.9} />
                )}
                <text x={bodyW} y={y + rowH / 2} dominantBaseline="middle" textAnchor="end" fontSize={Math.min(15, rowH * 0.36)} fontWeight={650} fill={c}>
                  {pctText(r.diffPct)}
                </text>
              </g>
            );
          })}
        </svg>
      </WidgetFrame>
    );
  }

  // ── 불릿: 실적 막대 + 계획 눈금 (기준축 0, 음수 포함 시 0 왼쪽으로) ──
  const all = rows.flatMap((r) => [r.actual, r.plan]).filter((v): v is number => v !== null);
  const lo = Math.min(0, ...all);
  const hi = Math.max(0, ...all) * 1.06 || 1;
  const rowH = Math.max(40, Math.min(78, bodyH / rows.length));
  const fits = Math.max(1, Math.floor(bodyH / rowH));
  const shown = rows.slice(0, fits);
  const x = (v: number) => ((v - lo) / (hi - lo)) * bodyW;
  const barH = Math.min(16, rowH * 0.26);
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={rows.length > shown.length ? `+${rows.length - shown.length}개` : aside}>
      <div style={{ position: 'absolute', inset: '6px 0 0 0', display: 'grid', alignContent: 'start', ...tabular }}>
        {shown.map((r, i) => {
          const c = statusColor(theme, r.status);
          return (
            <div key={i} style={{ height: rowH, display: 'grid', alignContent: 'center', gap: 7 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, fontSize: 14.5, minWidth: 0 }}>
                <b style={{ fontWeight: 600, color: theme.color.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{r.label}</b>
                <span style={{ marginLeft: 'auto', color: theme.color.ink, fontWeight: 650, whiteSpace: 'nowrap' }}>{fmt(r.actual)}</span>
                <span style={{ color: theme.color.muted, whiteSpace: 'nowrap' }}>
                  / {fmt(r.plan)}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: c, fontWeight: 600, whiteSpace: 'nowrap', minWidth: 74, justifyContent: 'flex-end' }}>
                  <StatusMark s={r.status} theme={theme} size={9} />
                  {r.rate !== null ? `${r.rate.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}%` : statusWord(r.status, d.polarity)}
                </span>
              </div>
              <svg width={bodyW} height={barH + 8} style={{ overflow: 'visible' }}>
                <rect x={0} y={4} width={bodyW} height={barH} rx={barH / 2} fill={theme.color.track} />
                {r.actual !== null ? (
                  <rect x={Math.min(x(0), x(r.actual))} y={4} width={Math.max(1.5, Math.abs(x(r.actual) - x(0)))} height={barH} rx={barH / 2} fill={r.status === 'good' ? ramp.solid : c} />
                ) : null}
                {r.plan !== null ? <rect x={x(r.plan) - 1.5} y={0} width={3} height={barH + 8} rx={1.5} fill={theme.color.ink} /> : null}
              </svg>
            </div>
          );
        })}
      </div>
    </WidgetFrame>
  );
}

// ── 핵심 인사이트 · 리스크 요약: 사용자가 쓴 문장만 보여준다 (자동 생성하지 않음) ──
const LEVEL = {
  good: { word: '긍정', mark: 'good' as VarianceStatus },
  info: { word: '참고', mark: 'none' as VarianceStatus },
  warn: { word: '주의', mark: 'warn' as VarianceStatus },
  risk: { word: '위험', mark: 'bad' as VarianceStatus },
};

export function InsightWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'insight'>>) {
  const items = widget.data.items.filter((i) => i.text.trim());
  if (!items.length) {
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <EmptyState theme={theme} text="인사이트를 입력하세요" />
      </WidgetFrame>
    );
  }
  const cards = widget.variant === 'cards' && width >= 480;
  const bodyH = height - PAD * 2 - TITLE_H;
  const fs = Math.max(14, Math.min(17, bodyH / (items.length * 2.6)));
  const counts = items.reduce<Record<string, number>>((a, i) => ((a[i.level] = (a[i.level] ?? 0) + 1), a), {});
  const aside = [counts.risk ? `위험 ${counts.risk}` : '', counts.warn ? `주의 ${counts.warn}` : ''].filter(Boolean).join(' · ') || undefined;
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={aside}>
      <div style={{ position: 'absolute', inset: '8px 0 0 0', display: 'grid', gridTemplateColumns: cards ? 'repeat(2, minmax(0, 1fr))' : '1fr', alignContent: 'start', gap: cards ? 10 : 0, overflow: 'hidden' }}>
        {items.map((it, i) => {
          const lv = LEVEL[it.level];
          const c = statusColor(theme, lv.mark);
          return (
            <div
              key={i}
              style={{
                display: 'grid',
                gridTemplateColumns: 'auto 1fr',
                gap: '4px 10px',
                padding: cards ? '12px 14px' : '10px 0',
                borderRadius: cards ? theme.radius.inner : 0,
                background: cards ? theme.color.track : undefined,
                borderBottom: cards || i === items.length - 1 ? undefined : `1px solid ${theme.color.hairline}`,
                fontSize: fs,
                lineHeight: 1.45,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: c, fontWeight: 700, fontSize: '0.8em', paddingTop: '0.18em', whiteSpace: 'nowrap' }}>
                <StatusMark s={lv.mark} theme={theme} size={9} />
                {lv.word}
              </span>
              <span style={{ color: theme.color.ink, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: cards ? 3 : 2, WebkitBoxOrient: 'vertical' }}>{it.text}</span>
            </div>
          );
        })}
      </div>
    </WidgetFrame>
  );
}
