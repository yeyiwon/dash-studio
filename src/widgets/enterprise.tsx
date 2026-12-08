// 업무 보고용 복합 위젯 — 범용 구조(항목·실적·계획·이전값). 재무 전용이 아니며 매출·비용·고객·주문 어디에나 쓴다.
//  KPI Icon Card · KPI Ring : 아이콘/원형 게이지 + 핵심 숫자 + 증감
//  KPI Summary (kpigroup)   : 여러 KPI를 한 위젯에 (전월·전년 대비 동시)
//  Report Table (fintable)  : 계층형 표 + 그룹 소계 + 합계 + 차이·달성률·전년비
//  Variance Bubble (bubble) : 예산 규모(x) × 편차율(y) × 실적(원 크기)
//  Ratio Gauge (gauge.ratio): 위험·주의·양호 구간이 있는 비율 게이지
import { LayeredStack } from './dimensional';
import type { CSSProperties, ReactNode } from 'react';
import { scaleLinear, scaleSqrt } from 'd3-scale';
import type { BizIcon, KpiData, ValueKind, WidgetInstance } from '@/shared-types';
import type { DashboardTheme } from '@/theme-engine';
import { BASIS_LABEL, deltaOf, fmtDelta, formatShort, formatValue, judge } from './format';
import { EmptyState, PAD, TITLE_H, WidgetFrame, tabular, type WidgetRenderProps } from './shared';
import { WARN, statusWord, varianceRows } from './report';

// ── 업무 아이콘 (24px, 선 아이콘. 이름만으로 뜻이 통하도록 글자와 함께 쓴다) ──
export const BIZ_ICONS: Record<BizIcon, { label: string; d: string }> = {
  revenue: { label: '매출', d: 'M12 3v18M16.5 7.5C16 5.9 14.3 5 12.2 5 9.7 5 8 6.3 8 8.2c0 4.3 8.6 2.6 8.6 7.1 0 2-1.9 3.4-4.6 3.4-2.3 0-4-1-4.6-2.8' },
  cost: { label: '비용', d: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3' },
  profit: { label: '이익', d: 'M4 17l5-5 4 4 7-8M15 8h5v5' },
  cash: { label: '현금', d: 'M3 7h18v12H3zM3 11h18M16 15h2' },
  customer: { label: '고객', d: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-7 8-7s8 3 8 7' },
  order: { label: '주문', d: 'M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10' },
  percent: { label: '비율', d: 'M6 18L18 6M8 9a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM16 18a1.5 1.5 0 100-3 1.5 1.5 0 000 3z' },
  target: { label: '목표', d: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01' },
  time: { label: '기간', d: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2' },
  chart: { label: '추이', d: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
  margin: { label: '마진', d: 'M12 3a9 9 0 109 9h-9z M14 3.2A9 9 0 0120.8 10H14z' },
  stock: { label: '재고', d: 'M3 8l9-5 9 5-9 5zM3 13l9 5 9-5M3 18l9 5 9-5' },
};

export function IconBadge({ icon, color, bg, size = 40 }: { icon: BizIcon; color: string; bg: string; size?: number }) {
  const ic = BIZ_ICONS[icon] ?? BIZ_ICONS.chart;
  return (
    <span style={{ width: size, height: size, borderRadius: size * 0.28, background: bg, display: 'grid', placeItems: 'center', flex: 'none' }} aria-hidden>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d={ic.d} />
      </svg>
    </span>
  );
}

/** 증감 칩: 화살표 모양 + 수치 + 말(개선·악화) — 색에만 의존하지 않는다 */
export function DeltaChip({ theme, value, previous, kind, polarity, label, small }: { theme: DashboardTheme; value: number; previous: number | null | undefined; kind: ValueKind; polarity: 'up-good' | 'down-good'; label: string; small?: boolean }) {
  const dl = deltaOf(value, previous ?? null, kind);
  if (!dl) return <span style={{ color: theme.color.muted, fontSize: small ? 12 : 13 }}>{label} —</span>;
  const v = judge(dl.amount, polarity);
  const c = v === 'flat' ? theme.color.muted : v === 'good' ? theme.color.positive : theme.color.negative;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: small ? 12 : 13.5, color: theme.color.muted, whiteSpace: 'nowrap', ...tabular }}>
      <span>{label}</span>
      <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden>
        <path d={dl.amount >= 0 ? 'M5 1L9.5 8.5H0.5Z' : 'M5 9L0.5 1.5H9.5Z'} fill={c} />
      </svg>
      <b style={{ color: c, fontWeight: 650 }}>{fmtDelta(dl)}</b>
    </span>
  );
}

function BigNumber({ theme, value, kind, unit, suffix, size, color }: { theme: DashboardTheme; value: number; kind: ValueKind; unit: WidgetInstance['style']['currencyUnit']; suffix?: string; size: number; color?: string }) {
  const f = formatValue(value, kind, unit, suffix);
  return (
    <span style={{ fontSize: size, fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: color ?? theme.color.ink, lineHeight: 1, whiteSpace: 'nowrap', ...tabular }}>
      {f.prefix ? <span style={{ fontSize: '0.42em', color: theme.color.muted, marginRight: 3 }}>{f.prefix}</span> : null}
      {f.number}
      {f.suffix ? <span style={{ fontSize: '0.42em', marginLeft: 2 }}>{f.suffix}</span> : null}
    </span>
  );
}

// ── KPI: 아이콘 + 숫자 + 증감 (전월·전년 동시) ──────────────
export function KpiIconCard({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'kpi'>>) {
  const d = widget.data as KpiData;
  const ramp = theme.palette[widget.style.color];
  const unit = widget.style.currencyUnit;
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const f = formatValue(d.value, d.kind, unit, d.countSuffix);
  const size = Math.max(28, Math.min(bodyH * 0.42, bodyW / Math.max(4, f.number.length * 0.6 + 1.6), 92));
  const icon = d.icon ?? 'chart';
  const basis = BASIS_LABEL[d.basis ?? 'mom'];
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: Math.max(10, size * 0.22) }}>
          <IconBadge icon={icon} color={ramp.solid} bg={ramp.soft} size={Math.max(34, Math.min(56, size * 0.82))} />
          <BigNumber theme={theme} value={d.value} kind={d.kind} unit={unit} suffix={d.countSuffix} size={size} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
          <DeltaChip theme={theme} value={d.value} previous={d.previous} kind={d.kind} polarity={d.polarity} label={`${basis} 대비`} />
          {d.yoy !== undefined && d.yoy !== null ? <DeltaChip theme={theme} value={d.value} previous={d.yoy} kind={d.kind} polarity={d.polarity} label="전년 대비" /> : null}
        </div>
      </div>
    </WidgetFrame>
  );
}

// ── KPI: 숫자 + 원형 게이지 (목표 달성률) ───────────────────
export function KpiRing({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'kpi'>>) {
  const d = widget.data as KpiData;
  const ramp = theme.palette[widget.style.color];
  const unit = widget.style.currencyUnit;
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const target = d.target ?? (d.basis === 'target' || d.basis === 'budget' ? d.previous : null);
  const rate = target && target > 0 ? (d.value / target) * 100 : null;
  const R = Math.max(26, Math.min(bodyH / 2 - 4, bodyW * 0.22));
  const sw = Math.max(6, R * 0.17);
  const C = 2 * Math.PI * (R - sw / 2);
  const shown = rate === null ? 0 : Math.max(0, Math.min(100, rate));
  const textW = bodyW - R * 2 - 18;
  const f = formatValue(d.value, d.kind, unit, d.countSuffix);
  const size = Math.max(24, Math.min(bodyH * 0.36, textW / Math.max(4, f.number.length * 0.6 + 1), 80));
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', gap: 18 }}>
        <svg width={R * 2} height={R * 2} viewBox={`0 0 ${R * 2} ${R * 2}`} role="img" aria-label={rate === null ? '목표 없음' : `목표 달성률 ${rate.toFixed(1)}%`} style={{ flex: 'none' }}>
          <circle cx={R} cy={R} r={R - sw / 2} fill="none" stroke={theme.color.track} strokeWidth={sw} />
          {rate !== null ? <circle cx={R} cy={R} r={R - sw / 2} fill="none" stroke={ramp.solid} strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${(shown / 100) * C} ${C}`} transform={`rotate(-90 ${R} ${R})`} /> : null}
          {rate !== null && rate > 100 ? <circle cx={R} cy={R} r={R - sw * 1.6} fill="none" stroke={ramp.solid} strokeOpacity={0.35} strokeWidth={sw * 0.45} strokeDasharray={`${(Math.min(100, rate - 100) / 100) * 2 * Math.PI * (R - sw * 1.6)} 9999`} transform={`rotate(-90 ${R} ${R})`} /> : null}
          <text x={R} y={R + R * 0.12} textAnchor="middle" fontSize={Math.max(12, R * 0.36)} fontWeight={700} fill={theme.color.ink} style={tabular}>
            {rate === null ? '—' : `${rate.toFixed(rate >= 100 ? 0 : 1)}%`}
          </text>
        </svg>
        <div style={{ minWidth: 0, display: 'grid', gap: 8 }}>
          <BigNumber theme={theme} value={d.value} kind={d.kind} unit={unit} suffix={d.countSuffix} size={size} />
          <span style={{ fontSize: 13.5, color: theme.color.muted, whiteSpace: 'nowrap', ...tabular }}>{target ? `목표 ${formatShort(target, d.kind, unit, d.countSuffix)}` : '목표를 입력하면 달성률이 보입니다'}</span>
          {d.previous !== null && !(d.basis === 'target' || d.basis === 'budget') ? <DeltaChip theme={theme} value={d.value} previous={d.previous} kind={d.kind} polarity={d.polarity} label={`${BASIS_LABEL[d.basis ?? 'mom']} 대비`} small /> : null}
        </div>
      </div>
    </WidgetFrame>
  );
}

// ── KPI Summary: 여러 KPI를 한 위젯에 ───────────────────────
export function KpiGroupWidget(props: WidgetRenderProps<WidgetInstance<'kpigroup'>>) {
  if (props.widget.variant === 'stack') return <LayeredStack {...props} />;
  return <KpiGroupBase {...props} />;
}

function KpiGroupBase({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'kpigroup'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const items = d.items.slice(0, 8);
  if (!items.length)
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <EmptyState theme={theme} text="지표를 추가하세요" />
      </WidgetFrame>
    );
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 6;
  const palette = theme.categorical;
  const colorOf = (i: number) => (i === 0 ? theme.palette[widget.style.color].solid : palette[i % palette.length]);
  const softOf = (i: number) => (i === 0 ? theme.palette[widget.style.color].soft : `${palette[i % palette.length]}1F`);

  if (widget.variant === 'list') {
    const rowH = Math.min(64, bodyH / items.length);
    const iconS = Math.max(24, Math.min(36, rowH * 0.62));
    const showYoy = bodyW > 420 && items.some((it) => it.yoy !== undefined && it.yoy !== null);
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div role="table" style={{ position: 'absolute', inset: 0, display: 'grid', gridAutoRows: rowH, alignContent: 'start' }}>
          {items.map((it, i) => (
            <div role="row" key={i} style={{ display: 'grid', gridTemplateColumns: `${iconS}px minmax(0,1fr) auto ${bodyW > 330 ? 'auto' : ''} ${showYoy ? 'auto' : ''}`, alignItems: 'center', gap: 12, borderTop: i ? `1px solid ${theme.color.hairline}` : 'none' }}>
              <IconBadge icon={it.icon} color={colorOf(i)} bg={softOf(i)} size={iconS} />
              <span role="cell" style={{ fontSize: 14, color: theme.color.inkSoft, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.label}</span>
              <span role="cell" style={{ fontSize: Math.max(16, Math.min(26, rowH * 0.42)), fontWeight: Math.max(600, theme.numberWeight), color: theme.color.ink, ...tabular }}>
                {formatShort(it.value, it.kind, unit, it.countSuffix)}
              </span>
              {bodyW > 330 ? <DeltaChip theme={theme} value={it.value} previous={it.previous} kind={it.kind} polarity={it.polarity} label="전월" small /> : null}
              {showYoy ? <DeltaChip theme={theme} value={it.value} previous={it.yoy} kind={it.kind} polarity={it.polarity} label="전년" small /> : null}
            </div>
          ))}
        </div>
      </WidgetFrame>
    );
  }

  // 타일: 칸 수는 너비·개수로 정한다 (한 칸 최소 150px)
  const cols = Math.max(1, Math.min(items.length, Math.floor((bodyW + 12) / 162), widget.variant === 'strip' ? items.length : 4));
  const rows = Math.ceil(items.length / cols);
  const cellH = (bodyH - (rows - 1) * 12) / rows;
  const cellW = (bodyW - (cols - 1) * 12) / cols;
  const size = Math.max(18, Math.min(cellH * 0.32, cellW / 6.2, 44));
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: cellH, gap: 12 }}>
        {items.map((it, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: widget.variant === 'strip' ? '0 0 0 14px' : '12px 14px', borderLeft: widget.variant === 'strip' && i ? `1px solid ${theme.color.hairline}` : 'none', borderRadius: widget.variant === 'strip' ? 0 : theme.radius.inner + 4, background: widget.variant === 'strip' ? 'transparent' : theme.color.track, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <IconBadge icon={it.icon} color={colorOf(i)} bg={widget.variant === 'strip' ? softOf(i) : theme.color.surface} size={Math.max(24, Math.min(32, cellH * 0.26))} />
              <span style={{ fontSize: 13, color: theme.color.inkSoft, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.label}</span>
            </div>
            <BigNumber theme={theme} value={it.value} kind={it.kind} unit={unit} suffix={it.countSuffix} size={size} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px' }}>
              <DeltaChip theme={theme} value={it.value} previous={it.previous} kind={it.kind} polarity={it.polarity} label="전월" small />
              {it.yoy !== undefined && it.yoy !== null && cellH > 110 ? <DeltaChip theme={theme} value={it.value} previous={it.yoy} kind={it.kind} polarity={it.polarity} label="전년" small /> : null}
            </div>
          </div>
        ))}
      </div>
    </WidgetFrame>
  );
}

// ── Report Table: 계층 + 소계 + 합계 ─────────────────────────
export interface ReportRow {
  label: string;
  level: 0 | 1 | 2;
  actual: number | null;
  plan: number | null;
  prior: number | null;
  /** 'group' = 그룹 머리 줄(자식의 소계), 'item', 'total' = 전체 합계 */
  role: 'group' | 'item' | 'total';
}

const sumOr = (xs: (number | null)[]) => (xs.some((x) => typeof x === 'number') ? xs.reduce<number>((a, x) => a + (typeof x === 'number' ? x : 0), 0) : null);

/**
 * 입력 줄 → 표시 줄. level 0 줄은 그룹 머리이며 바로 아래의 level 1 줄들을 합한 소계를 갖는다
 * (그룹 줄에 직접 값을 넣었더라도 자식이 있으면 자식 합계를 쓴다 — 표 안의 숫자가 서로 맞도록).
 * 마지막에 그룹 소계들의 합계 줄을 붙인다.
 */
export function reportRows(rows: { label: string; level: number; actual: number | null; plan: number | null; prior?: number | null }[], withTotal: boolean, totalLabel = '합계'): ReportRow[] {
  const out: ReportRow[] = [];
  const groups: ReportRow[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.level === 0) {
      const kids: typeof rows = [];
      let j = i + 1;
      while (j < rows.length && rows[j].level > 0) kids.push(rows[j++]);
      const g: ReportRow = kids.length
        ? { label: r.label, level: 0, role: 'group', actual: sumOr(kids.map((k) => k.actual)), plan: sumOr(kids.map((k) => k.plan)), prior: sumOr(kids.map((k) => k.prior ?? null)) }
        : { label: r.label, level: 0, role: 'group', actual: r.actual, plan: r.plan, prior: r.prior ?? null };
      out.push(g);
      groups.push(g);
      for (const k of kids) out.push({ label: k.label, level: 1, role: 'item', actual: k.actual, plan: k.plan, prior: k.prior ?? null });
      i = j - 1;
    } else {
      // 그룹 없이 시작한 줄
      const it: ReportRow = { label: r.label, level: 1, role: 'item', actual: r.actual, plan: r.plan, prior: r.prior ?? null };
      out.push(it);
      groups.push(it);
    }
  }
  if (withTotal && groups.length > 1) out.push({ label: totalLabel, level: 0, role: 'total', actual: sumOr(groups.map((g) => g.actual)), plan: sumOr(groups.map((g) => g.plan)), prior: sumOr(groups.map((g) => g.prior)) });
  return out;
}

export function FinTableWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'fintable'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const rows = reportRows(d.rows, d.total !== false, d.totalLabel || '합계');
  if (!rows.length)
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <EmptyState theme={theme} text="행이 없습니다" />
      </WidgetFrame>
    );
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 6;
  const hasPrior = rows.some((r) => r.prior !== null);
  const cols = ['실적', d.planLabel || '계획', '차이', '달성률', ...(hasPrior && bodyW > 560 ? ['전년비'] : [])].slice(0, bodyW > 470 ? 5 : bodyW > 380 ? 4 : 2);
  const headH = 30;
  const rowH = Math.max(22, Math.min(36, (bodyH - headH) / rows.length));
  const fs = Math.max(11.5, Math.min(14, rowH * 0.46));
  const fmt = (v: number | null) => (v === null ? '—' : formatShort(v, d.kind, unit, d.countSuffix));
  const vr = varianceRows(rows.map((r) => ({ label: r.label, actual: r.actual, plan: r.plan })), d.polarity);
  const cell = (r: ReportRow, i: number, c: string): ReactNode => {
    const v = vr[i];
    if (c === '실적') return fmt(r.actual);
    if (c === '차이') return v.diff === null ? '—' : <span style={{ color: v.status === 'good' ? theme.color.positive : v.status === 'bad' ? theme.color.negative : v.status === 'warn' ? WARN : theme.color.muted }}>{`${v.diff > 0 ? '+' : v.diff < 0 ? '−' : ''}${formatShort(Math.abs(v.diff), d.kind, unit, d.countSuffix)}`}</span>;
    if (c === '달성률') return v.rate === null ? '—' : `${v.rate.toFixed(1)}%`;
    if (c === '전년비') {
      const dl = r.actual !== null ? deltaOf(r.actual, r.prior, d.kind) : null;
      return dl ? `${dl.amount >= 0 ? '+' : '−'}${fmtDelta(dl)}` : '—';
    }
    return fmt(r.plan);
  };
  const shown = rows.slice(0, Math.max(1, Math.floor((bodyH - headH) / rowH)));
  const hidden = rows.length - shown.length;
  const grid: CSSProperties = { display: 'grid', gridTemplateColumns: `minmax(0, 1.5fr) repeat(${cols.length}, minmax(0, 1fr))`, alignItems: 'center', columnGap: 10 };
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={hidden ? `+${hidden}행 숨김` : undefined}>
      <div role="table" aria-label={widget.title} style={{ position: 'absolute', inset: 0, fontSize: fs, ...tabular }}>
        <div role="row" style={{ ...grid, height: headH, borderBottom: `1.5px solid ${theme.color.ink}`, color: theme.color.muted, fontSize: fs - 1, fontWeight: 600 }}>
          <span role="columnheader">항목</span>
          {cols.map((c) => (
            <span role="columnheader" key={c} style={{ textAlign: 'right' }}>
              {c}
            </span>
          ))}
        </div>
        {shown.map((r, i) => {
          const strong = r.role !== 'item';
          const total = r.role === 'total';
          return (
            <div role="row" key={i} data-role={r.role} style={{ ...grid, height: rowH, borderBottom: total ? 'none' : `1px solid ${theme.color.hairline}`, borderTop: total ? `1.5px solid ${theme.color.ink}` : undefined, background: r.role === 'group' && widget.variant !== 'flat' ? theme.color.track : 'transparent', fontWeight: strong ? 650 : 450, color: strong ? theme.color.ink : theme.color.inkSoft }}>
              <span role="cell" style={{ paddingLeft: r.level * 16 + (r.role === 'group' ? 6 : 0), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {r.role === 'group' && widget.variant !== 'flat' ? `${r.label} 소계` : r.label}
              </span>
              {cols.map((c) => (
                <span role="cell" key={c} style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {cell(r, i, c)}
                </span>
              ))}
            </div>
          );
        })}
      </div>
    </WidgetFrame>
  );
}

// ── Variance Bubble ─────────────────────────────────────────
export function BubbleWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'bubble'>>) {
  const d = widget.data;
  const unit = widget.style.currencyUnit;
  const rows = varianceRows(d.items, d.polarity).filter((r) => r.plan !== null && r.actual !== null && r.plan > 0);
  if (!rows.length)
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <EmptyState theme={theme} text="예산과 실적을 입력하세요" />
      </WidgetFrame>
    );
  const W = width - PAD * 2;
  const H = height - PAD * 2 - TITLE_H - 6;
  const left = 46;
  const bottom = 26;
  const top = 10;
  const right = 12;
  const pcts = rows.map((r) => r.diffPct ?? 0);
  const span = Math.max(10, ...pcts.map((p) => Math.abs(p))) * 1.25;
  const x = scaleLinear().domain([0, Math.max(...rows.map((r) => r.plan!)) * 1.12]).range([left, W - right]);
  const y = scaleLinear().domain([-span, span]).range([H - bottom, top]);
  const rmax = Math.max(10, Math.min(36, Math.min(W, H) * 0.11));
  const r = scaleSqrt().domain([0, Math.max(...rows.map((q) => Math.abs(q.actual!)))]).range([4, rmax]);
  const ramp = theme.palette[widget.style.color];
  const colorOf = (s: string) => (s === 'good' ? theme.color.positive : s === 'warn' ? WARN : s === 'bad' ? theme.color.negative : theme.color.muted);
  const ticks = y.ticks(4);
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={`원 크기 = 실적 · 세로 = ${d.planLabel || '예산'} 대비 차이율`}>
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} role="img" aria-label={`${widget.title}: ${rows.map((q) => `${q.label} ${q.diffPct === null ? '' : q.diffPct.toFixed(1) + '%'}`).join(', ')}`}>
        {widget.variant === 'quadrant' ? (
          <>
            <rect x={left} y={top} width={W - right - left} height={y(0) - top} fill={d.polarity === 'up-good' ? theme.color.positive : theme.color.negative} opacity={0.05} />
            <rect x={left} y={y(0)} width={W - right - left} height={H - bottom - y(0)} fill={d.polarity === 'up-good' ? theme.color.negative : theme.color.positive} opacity={0.05} />
          </>
        ) : null}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={W - right} y1={y(t)} y2={y(t)} stroke={theme.color.hairline} strokeWidth={t === 0 ? 1.5 : 1} strokeDasharray={t === 0 ? undefined : '3 4'} />
            <text x={left - 8} y={y(t) + 4} textAnchor="end" fontSize={11.5} fill={theme.color.muted} style={tabular}>
              {t > 0 ? '+' : ''}
              {t}%
            </text>
          </g>
        ))}
        <text x={W - right} y={H - 6} textAnchor="end" fontSize={11.5} fill={theme.color.muted}>
          {d.planLabel || '예산'} 규모 →
        </text>
        {rows
          .map((q, i) => ({ q, i }))
          .sort((a, b) => Math.abs(b.q.actual!) - Math.abs(a.q.actual!))
          .map(({ q, i }) => {
            const cx = x(q.plan!);
            const cy = y(Math.max(-span, Math.min(span, q.diffPct ?? 0)));
            const rr = r(Math.abs(q.actual!));
            const c = colorOf(q.status);
            return (
              <g key={i}>
                <circle cx={cx} cy={cy} r={rr} fill={c} fillOpacity={0.22} stroke={c} strokeWidth={1.5} />
                <text x={cx} y={cy - rr - 5} textAnchor="middle" fontSize={12} fontWeight={600} fill={theme.color.inkSoft}>
                  {q.label}
                </text>
                {rr > 16 ? (
                  <text x={cx} y={cy + 4} textAnchor="middle" fontSize={11} fontWeight={650} fill={theme.color.ink} style={tabular}>
                    {q.diffPct === null ? '—' : `${q.diffPct > 0 ? '+' : ''}${q.diffPct.toFixed(1)}%`}
                  </text>
                ) : null}
              </g>
            );
          })}
      </svg>
      <span style={{ position: 'absolute', left: 0, bottom: -4, fontSize: 11.5, color: theme.color.muted }}>
        {rows.filter((q) => q.status === 'bad').length ? `${statusWord('bad', d.polarity)} ${rows.filter((q) => q.status === 'bad').length}개` : '모두 범위 안'} · 실적 {formatShort(rows.reduce((a, q) => a + q.actual!, 0), d.kind, unit, d.countSuffix)}
      </span>
    </WidgetFrame>
  );
}

// ── Ratio Gauge: 위험·주의·양호 구간 + 바늘 ─────────────────
export function RatioGauge({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'gauge'>>) {
  const d = widget.data;
  const v = Number(d.percent);
  const min = d.min ?? 0;
  const max = d.max ?? 200;
  const warnAt = d.warnAt ?? 100;
  const goodAt = d.goodAt ?? 150;
  const higherBetter = (d.direction ?? 'up') === 'up';
  const W = width - PAD * 2;
  const H = height - PAD * 2 - TITLE_H;
  const numSize = Math.max(20, Math.min(40, H * 0.16));
  const R = Math.max(40, Math.min(W / 2 - 14, H - numSize - 40));
  const cx = W / 2;
  const cy = R + 6;
  const ang = (t: number) => Math.PI + ((Math.max(min, Math.min(max, t)) - min) / (max - min)) * Math.PI;
  const pt = (a: number, rr: number) => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
  const arc = (a0: number, a1: number, rr: number) => {
    const [x0, y0] = pt(a0, rr);
    const [x1, y1] = pt(a1, rr);
    return `M${x0} ${y0} A${rr} ${rr} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`;
  };
  const sw = Math.max(10, R * 0.16);
  const bands = higherBetter
    ? [
        [min, warnAt, theme.color.negative],
        [warnAt, goodAt, WARN],
        [goodAt, max, theme.color.positive],
      ]
    : [
        [min, warnAt, theme.color.positive],
        [warnAt, goodAt, WARN],
        [goodAt, max, theme.color.negative],
      ];
  const state = !Number.isFinite(v) ? null : higherBetter ? (v >= goodAt ? 'good' : v >= warnAt ? 'warn' : 'bad') : v <= warnAt ? 'good' : v <= goodAt ? 'warn' : 'bad';
  const word = state === 'good' ? '양호' : state === 'warn' ? '주의' : state === 'bad' ? '위험' : '—';
  const a = ang(Number.isFinite(v) ? v : min);
  const [nx, ny] = pt(a, R - sw * 1.4);
  const [bx, by] = pt(a, sw * 0.9);
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }} role="img" aria-label={`${widget.title} ${Number.isFinite(v) ? v : '—'}${d.unitLabel ?? '%'} ${word}`}>
        {bands.map(([s, e, c], i) => (
          <path key={i} d={arc(ang(s as number) + 0.012, ang(e as number) - 0.012, R - sw / 2)} fill="none" stroke={c as string} strokeOpacity={0.85} strokeWidth={sw} />
        ))}
        {[min, warnAt, goodAt, max].map((t) => {
          const [tx, ty] = pt(ang(t), R + 10);
          return (
            <text key={t} x={tx} y={ty + 4} textAnchor="middle" fontSize={11} fill={theme.color.muted} style={tabular}>
              {t}
            </text>
          );
        })}
        <line x1={bx} y1={by} x2={nx} y2={ny} stroke={theme.color.ink} strokeWidth={3} strokeLinecap="round" />
        <circle cx={cx} cy={cy} r={6} fill="none" stroke={theme.color.ink} strokeWidth={2.5} />
        <text x={cx} y={cy + numSize + 6} textAnchor="middle" fontSize={numSize} fontWeight={theme.numberWeight} fill={theme.color.ink} style={tabular}>
          {Number.isFinite(v) ? v.toLocaleString('ko-KR', { maximumFractionDigits: 1 }) : '—'}
          <tspan fontSize="0.5em">{d.unitLabel ?? '%'}</tspan>
        </text>
        <text x={cx} y={cy + numSize + 26} textAnchor="middle" fontSize={13} fontWeight={650} fill={state === 'good' ? theme.color.positive : state === 'warn' ? WARN : state === 'bad' ? theme.color.negative : theme.color.muted}>
          {word}
          <tspan fill={theme.color.muted} fontWeight={450}>{d.caption ? ` · ${d.caption}` : ''}</tspan>
        </text>
      </svg>
    </WidgetFrame>
  );
}
