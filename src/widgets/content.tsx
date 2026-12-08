// 생산성·시간·콘텐츠 위젯: 표 · 타임라인 · 체크리스트 · 텍스트 · 시계 · 캘린더 · 이미지
'use client';
import { useEffect, useState } from 'react';
import type { WidgetInstance } from '@/shared-types';
import { EmptyState, PAD, TITLE_H, WidgetFrame, densityOf, tabular, type WidgetRenderProps } from './shared';

// ── 표 ──
export function TableWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'table'>>) {
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  if (!d.columns.length) {
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <EmptyState theme={theme} text="열이 없습니다" />
      </WidgetFrame>
    );
  }
  const bodyH = height - PAD * 2 - TITLE_H - 8;
  const rowH = Math.max(30, Math.min(46, bodyH / (d.rows.length + 1)));
  const fits = Math.max(0, Math.floor(bodyH / rowH) - 1);
  const rows = d.rows.slice(0, fits);
  const hidden = d.rows.length - rows.length;
  const numeric = (s: string) => /^[-+]?[\d,.]+\s*[%억만원건개명]*$/.test(s.trim());
  const striped = widget.variant === 'striped';
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={hidden > 0 ? `+${hidden}행 더 있음` : undefined}>
      <table style={{ position: 'absolute', top: 8, left: 0, width: '100%', borderCollapse: 'collapse', fontSize: Math.min(15, rowH * 0.38), ...tabular }}>
        <thead>
          <tr style={{ height: rowH }}>
            {d.columns.map((c, j) => (
              <th
                key={j}
                style={{
                  textAlign: j === 0 ? 'left' : 'right',
                  color: striped ? ramp.ink : theme.color.muted,
                  fontWeight: 600,
                  fontSize: '0.86em',
                  borderBottom: `1.5px solid ${striped ? ramp.solid : theme.color.hairline}`,
                  padding: '0 10px',
                  whiteSpace: 'nowrap',
                }}
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} style={{ height: rowH, background: striped && i % 2 === 1 ? ramp.soft : undefined }}>
              {d.columns.map((_, j) => (
                <td
                  key={j}
                  style={{
                    textAlign: j === 0 ? 'left' : numeric(r[j] ?? '') ? 'right' : 'right',
                    color: j === 0 ? theme.color.ink : theme.color.inkSoft,
                    fontWeight: j === 0 ? 550 : 450,
                    borderBottom: striped ? undefined : `1px solid ${theme.color.hairline}`,
                    padding: '0 10px',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: 0,
                    borderRadius: striped ? 6 : undefined,
                  }}
                >
                  {r[j] ?? ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </WidgetFrame>
  );
}

// ── 타임라인: 행 = [단계, 일정, 상태(완료/진행/예정)] ──
const STATUS = { 완료: 'done', 진행: 'now', 예정: 'next' } as const;
export function TimelineWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'timeline'>>) {
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const items = d.rows.map((r) => ({ label: r[0] ?? '', date: r[1] ?? '', status: STATUS[(r[2] ?? '').trim() as keyof typeof STATUS] ?? 'next' }));
  if (!items.length) {
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <EmptyState theme={theme} text="단계를 추가하세요" />
      </WidgetFrame>
    );
  }
  const vertical = widget.variant === 'vertical' || bodyH > bodyW * 0.9;
  const dot = (s: string) => (
    <span
      style={{
        width: 16,
        height: 16,
        borderRadius: '50%',
        flex: 'none',
        background: s === 'done' ? ramp.solid : theme.color.surface,
        border: `3px solid ${s === 'next' ? theme.color.track : ramp.solid}`,
        boxShadow: s === 'now' ? `0 0 0 5px ${ramp.soft}` : undefined,
        boxSizing: 'border-box',
      }}
    />
  );
  if (vertical) {
    const step = Math.min(64, bodyH / items.length);
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: '8px 0 0 0' }}>
          <div style={{ position: 'absolute', left: 7, top: 10, height: step * (items.length - 1), width: 2, background: theme.color.track }} />
          {items.map((it, i) => (
            <div key={i} style={{ position: 'absolute', top: i * step, left: 0, right: 0, display: 'flex', alignItems: 'center', gap: 14 }}>
              {dot(it.status)}
              <span style={{ fontSize: 15, fontWeight: it.status === 'now' ? 650 : 500, color: it.status === 'next' ? theme.color.muted : theme.color.ink, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.label}</span>
              <span style={{ fontSize: 13, color: theme.color.muted, whiteSpace: 'nowrap', ...tabular }}>{it.date}</span>
            </div>
          ))}
        </div>
      </WidgetFrame>
    );
  }
  const n = items.length;
  const col = bodyW / n;
  const doneCount = items.filter((x) => x.status === 'done').length + items.filter((x) => x.status === 'now').length * 0.5;
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ position: 'relative', height: 16 }}>
          <div style={{ position: 'absolute', left: col / 2, right: col / 2, top: 7, height: 2, background: theme.color.track }} />
          <div style={{ position: 'absolute', left: col / 2, width: Math.max(0, (doneCount - 0.5) / Math.max(1, n - 1)) * (bodyW - col), top: 7, height: 2, background: ramp.solid }} />
          {items.map((it, i) => (
            <div key={i} style={{ position: 'absolute', left: col * i + col / 2 - 8, top: 0 }}>
              {dot(it.status)}
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', marginTop: 14 }}>
          {items.map((it, i) => (
            <div key={i} style={{ width: col, textAlign: 'center', padding: '0 4px', boxSizing: 'border-box' }}>
              <div style={{ fontSize: 14.5, fontWeight: it.status === 'now' ? 650 : 500, color: it.status === 'next' ? theme.color.muted : theme.color.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.label}</div>
              <div style={{ fontSize: 12.5, color: theme.color.muted, marginTop: 4, ...tabular }}>{it.date}</div>
            </div>
          ))}
        </div>
      </div>
    </WidgetFrame>
  );
}

// ── 체크리스트 ──
export function ChecklistWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'checklist'>>) {
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const bodyH = height - PAD * 2 - TITLE_H - 8;
  const done = d.items.filter((x) => x.done).length;
  const rowH = Math.max(30, Math.min(42, bodyH / Math.max(1, d.items.length)));
  const fits = Math.floor(bodyH / rowH);
  const shown = d.items.slice(0, fits);
  const card = widget.variant === 'cards';
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={<span style={tabular}>{`${done} / ${d.items.length}`}</span>}>
      {d.items.length ? (
        <div style={{ position: 'absolute', inset: '8px 0 0 0', display: 'grid', alignContent: 'start', gap: card ? 6 : 0 }}>
          {shown.map((it, i) => (
            <div
              key={i}
              style={{
                height: card ? rowH - 6 : rowH,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: card ? '0 12px' : 0,
                borderRadius: card ? 10 : 0,
                background: card ? (it.done ? ramp.soft : theme.color.track) : undefined,
                borderBottom: card ? undefined : `1px solid ${theme.color.hairline}`,
              }}
            >
              <span
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: card ? '50%' : 6,
                  flex: 'none',
                  display: 'grid',
                  placeItems: 'center',
                  background: it.done ? ramp.solid : 'transparent',
                  border: it.done ? 'none' : `2px solid ${theme.color.muted}`,
                  boxSizing: 'border-box',
                }}
              >
                {it.done ? (
                  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
                    <path d="M2.5 6.2l2.4 2.4 4.6-5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : null}
              </span>
              <span style={{ fontSize: 15, color: it.done ? theme.color.muted : theme.color.ink, textDecoration: it.done ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.text}</span>
            </div>
          ))}
          {d.items.length > shown.length ? <div style={{ fontSize: 12.5, color: theme.color.muted, paddingTop: 6 }}>외 {d.items.length - shown.length}개</div> : null}
        </div>
      ) : (
        <EmptyState theme={theme} text="할 일을 추가하세요" />
      )}
    </WidgetFrame>
  );
}

// ── 텍스트: 메모 · 헤드라인 · 인용 ──
export function TextWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'text'>>) {
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const len = Math.max(8, d.text.length);
  if (widget.variant === 'headline') {
    // 글자가 상자를 넘지 않는 가장 큰 크기: 한 글자 폭 ≈ 0.98em(한글)/0.6em(라틴), 줄 높이 1.08
    const noteH = d.note ? 30 : 0;
    const em = [...d.text].reduce((a, ch) => a + (/[\u3131-\uD79D]/.test(ch) ? 0.98 : ch === ' ' ? 0.3 : 0.62), 0);
    const words = d.text.split(/\s+/).map((w) => [...w].reduce((a, ch) => a + (/[\u3131-\uD79D]/.test(ch) ? 0.98 : 0.62), 0));
    let size = 96;
    while (size > 20) {
      const perLine = bodyW / size;
      const lines = Math.max(Math.ceil(em / perLine), words.some((w) => w > perLine) ? 99 : 1) + d.text.split('\n').length - 1;
      if (lines * size * 1.1 <= bodyH - noteH) break;
      size -= 2;
    }
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 10 }}>
          <div style={{ fontSize: size, lineHeight: 1.08, fontWeight: 720, letterSpacing: '-0.035em', color: theme.color.ink, wordBreak: 'keep-all', overflow: 'hidden' }}>{d.text}</div>
          {d.note ? <div style={{ fontSize: 14, color: ramp.ink, fontWeight: 600 }}>{d.note}</div> : null}
        </div>
      </WidgetFrame>
    );
  }
  if (widget.variant === 'quote') {
    const size = Math.max(17, Math.min(40, Math.sqrt((bodyW * bodyH) / len) * 0.72));
    return (
      <WidgetFrame theme={theme} title={widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', gap: 16 }}>
          <div style={{ width: 4, borderRadius: 2, background: ramp.solid, flex: 'none' }} />
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 12, minWidth: 0 }}>
            <div style={{ fontSize: size, lineHeight: 1.4, fontWeight: 500, color: theme.color.ink, wordBreak: 'keep-all', overflow: 'hidden' }}>“{d.text}”</div>
            {d.note ? <div style={{ fontSize: 14, color: theme.color.muted }}>— {d.note}</div> : null}
          </div>
        </div>
      </WidgetFrame>
    );
  }
  // 메모: 종이 노트 느낌의 따뜻한 면 + 줄
  const lineH = 30;
  return (
    <WidgetFrame theme={theme} title={widget.title} style={{ background: `linear-gradient(180deg, ${ramp.soft}, transparent 140%), ${theme.color.surface}` }}>
      <div
        style={{
          position: 'absolute',
          inset: '6px 0 0 0',
          fontSize: 16,
          lineHeight: `${lineH}px`,
          color: theme.color.inkSoft,
          whiteSpace: 'pre-wrap',
          wordBreak: 'keep-all',
          overflow: 'hidden',
          backgroundImage: `repeating-linear-gradient(180deg, transparent 0 ${lineH - 1}px, ${theme.color.hairline} ${lineH - 1}px ${lineH}px)`,
        }}
      >
        {d.text}
        {d.note ? <div style={{ color: theme.color.muted, fontSize: 13.5 }}>{d.note}</div> : null}
      </div>
    </WidgetFrame>
  );
}

// ── 시계: 디지털 · 아날로그. 출력(PNG)에는 출력 순간의 시각이 담긴다 ──
function useNow() {
  // 서버 렌더와 첫 화면이 같도록 처음엔 null, 마운트 후 현재 시각으로 1초마다 갱신
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function partsIn(now: Date, timeZone: string) {
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: timeZone || undefined, hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23', weekday: 'short', month: 'numeric', day: 'numeric' });
    const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
    return { h: Number(p.hour) % 24, m: Number(p.minute), s: Number(p.second), month: Number(p.month), day: Number(p.day), ok: true };
  } catch {
    return { h: now.getHours(), m: now.getMinutes(), s: now.getSeconds(), month: now.getMonth() + 1, day: now.getDate(), ok: false };
  }
}

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

export function ClockWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'clock'>>) {
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const now = useNow();
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const density = densityOf(width, height);
  const t = now ? partsIn(now, d.timeZone) : { h: 10, m: 10, s: 30, month: 1, day: 1, ok: true };
  const wd = now ? WEEK[new Date(now.toLocaleString('en-US', { timeZone: d.timeZone || undefined })).getDay()] : '';
  const sub = now ? `${t.month}월 ${t.day}일 ${wd}요일` : '';
  if (widget.variant === 'analog') {
    const side = Math.min(bodyW, bodyH - (density === 'compact' ? 0 : 24));
    const c = side / 2;
    const hand = (deg: number, len: number, w: number, color: string) => {
      const a = ((deg - 90) * Math.PI) / 180;
      return <line x1={c} y1={c} x2={(c + Math.cos(a) * len).toFixed(2)} y2={(c + Math.sin(a) * len).toFixed(2)} stroke={color} strokeWidth={w} strokeLinecap="round" />;
    };
    return (
      <WidgetFrame theme={theme} title={d.label || widget.title}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <svg width={side} height={side}>
            <circle cx={c} cy={c} r={c - 2} fill={theme.color.track} />
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i * 30 * Math.PI) / 180;
              const r0 = c - 10;
              const r1 = c - (i % 3 === 0 ? 22 : 16);
              return <line key={i} x1={(c + Math.sin(a) * r0).toFixed(2)} y1={(c - Math.cos(a) * r0).toFixed(2)} x2={(c + Math.sin(a) * r1).toFixed(2)} y2={(c - Math.cos(a) * r1).toFixed(2)} stroke={theme.color.inkSoft} strokeWidth={i % 3 === 0 ? 3 : 1.5} strokeLinecap="round" />;
            })}
            {hand(t.h * 30 + t.m * 0.5, c * 0.5, Math.max(4, c * 0.06), theme.color.ink)}
            {hand(t.m * 6 + t.s * 0.1, c * 0.74, Math.max(3, c * 0.04), theme.color.ink)}
            {hand(t.s * 6, c * 0.8, 1.6, ramp.solid)}
            <circle cx={c} cy={c} r={5} fill={ramp.solid} />
          </svg>
          {density !== 'compact' ? <div style={{ fontSize: 13.5, color: theme.color.muted }}>{sub}</div> : null}
        </div>
      </WidgetFrame>
    );
  }
  const hh = d.hour12 ? ((t.h + 11) % 12) + 1 : t.h;
  const ap = d.hour12 ? (t.h < 12 ? '오전' : '오후') : '';
  const text = `${String(hh).padStart(d.hour12 ? 1 : 2, '0')}:${String(t.m).padStart(2, '0')}`;
  const size = Math.max(32, Math.min(bodyH * 0.62, bodyW / (text.length * 0.6 + (ap ? 1.2 : 0)), 150));
  return (
    <WidgetFrame theme={theme} title={d.label || widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, lineHeight: 0.95, whiteSpace: 'nowrap', ...tabular }}>
          {ap ? <span style={{ fontSize: size * 0.28, fontWeight: 600, color: ramp.ink }}>{ap}</span> : null}
          <span style={{ fontSize: size, fontWeight: 300, letterSpacing: '-0.04em', color: theme.color.ink }}>{text}</span>
        </div>
        {density !== 'compact' ? <div style={{ fontSize: 14, color: theme.color.muted }}>{sub}{!t.ok ? ' · 시간대 확인 필요' : ''}</div> : null}
      </div>
    </WidgetFrame>
  );
}

// ── 캘린더: 월 달력 · 일정 목록 ──
export function CalendarWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'calendar'>>) {
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H - 6;
  const year = Math.round(d.year) || 2026;
  const month = Math.min(12, Math.max(1, Math.round(d.month) || 1));
  const days = new Date(year, month, 0).getDate();
  const first = new Date(year, month - 1, 1).getDay();
  const events = d.events.filter((e) => e.value >= 1 && e.value <= days).sort((a, b) => a.value - b.value);
  const marked = new Map<number, string[]>();
  for (const e of events) marked.set(e.value, [...(marked.get(e.value) ?? []), e.label]);
  const title = `${year}년 ${month}월`;
  if (widget.variant === 'agenda') {
    const rowH = Math.max(34, Math.min(52, bodyH / Math.max(1, events.length)));
    const fit = events.slice(0, Math.floor(bodyH / rowH));
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={title}>
        <div style={{ position: 'absolute', inset: '6px 0 0 0', display: 'grid', alignContent: 'start' }}>
          {fit.map((e, i) => (
            <div key={i} style={{ height: rowH, display: 'flex', alignItems: 'center', gap: 14, borderBottom: `1px solid ${theme.color.hairline}` }}>
              <div style={{ width: 44, textAlign: 'center', flex: 'none', ...tabular }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: ramp.ink, lineHeight: 1 }}>{e.value}</div>
                <div style={{ fontSize: 11.5, color: theme.color.muted }}>{WEEK[new Date(year, month - 1, e.value).getDay()]}</div>
              </div>
              <div style={{ fontSize: 15, color: theme.color.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.label}</div>
            </div>
          ))}
          {!events.length ? <EmptyState theme={theme} text="일정이 없습니다" /> : null}
        </div>
      </WidgetFrame>
    );
  }
  const weeks = Math.ceil((first + days) / 7);
  const headH = 22;
  if (widget.variant === 'minimal') {
    // 미니멀: 숫자만, 일정 있는 날은 아래 점. 넓으면 오른쪽에 다가오는 일정
    const side = bodyW > bodyH * 1.5 && events.length > 0;
    const gw = side ? bodyW * 0.56 : bodyW;
    const mcw = gw / 7;
    const mch = (bodyH - headH) / weeks;
    return (
      <WidgetFrame theme={theme} title={widget.title} aside={title}>
        <div style={{ position: 'absolute', inset: '6px 0 0 0', ...tabular }}>
          {WEEK.map((w, i) => (
            <div key={w} style={{ position: 'absolute', left: i * mcw, top: 0, width: mcw, textAlign: 'center', fontSize: 11.5, letterSpacing: '0.04em', color: theme.color.muted }}>
              {w}
            </div>
          ))}
          {Array.from({ length: days }, (_, k) => {
            const day = k + 1;
            const idx = first + k;
            const ev = marked.get(day);
            return (
              <div key={day} style={{ position: 'absolute', left: (idx % 7) * mcw, top: headH + Math.floor(idx / 7) * mch, width: mcw, height: mch, display: 'grid', placeItems: 'center' }}>
                <span style={{ fontSize: Math.min(16, mch * 0.42), fontWeight: ev ? 700 : 400, color: ev ? theme.color.ink : theme.color.inkSoft }}>{day}</span>
                {ev ? <i style={{ position: 'absolute', bottom: Math.max(2, mch * 0.12), width: 5, height: 5, borderRadius: '50%', background: ramp.solid }} /> : null}
              </div>
            );
          })}
          {side ? (
            <div style={{ position: 'absolute', left: gw + 24, right: 0, top: 0, bottom: 0, borderLeft: `1px solid ${theme.color.hairline}`, paddingLeft: 20, display: 'grid', alignContent: 'start', gap: 12 }}>
              {events.slice(0, Math.max(1, Math.floor(bodyH / 44))).map((e, i) => (
                <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'baseline', minWidth: 0 }}>
                  <span style={{ fontSize: 18, fontWeight: theme.numberWeight, color: ramp.ink, minWidth: 26 }}>{e.value}</span>
                  <span style={{ fontSize: 14, color: theme.color.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.label}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </WidgetFrame>
    );
  }
  const cw = bodyW / 7;
  const ch = (bodyH - headH) / weeks;
  const big = ch > 54 && cw > 70;
  return (
    <WidgetFrame theme={theme} title={widget.title} aside={title}>
      <div style={{ position: 'absolute', inset: '6px 0 0 0', ...tabular }}>
        <div style={{ display: 'flex', height: headH }}>
          {WEEK.map((w, i) => (
            <div key={w} style={{ width: cw, textAlign: 'center', fontSize: 12, fontWeight: 600, color: i === 0 ? theme.color.negative : theme.color.muted }}>
              {w}
            </div>
          ))}
        </div>
        {Array.from({ length: days }, (_, k) => {
          const day = k + 1;
          const idx = first + k;
          const col = idx % 7;
          const row = Math.floor(idx / 7);
          const ev = marked.get(day);
          return (
            <div key={day} style={{ position: 'absolute', left: col * cw, top: headH + row * ch, width: cw, height: ch, padding: 3, boxSizing: 'border-box' }}>
              <div
                style={{
                  height: '100%',
                  borderRadius: 8,
                  background: ev ? ramp.soft : undefined,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: big ? 'flex-start' : 'center',
                  justifyContent: big ? 'flex-start' : 'center',
                  padding: big ? '4px 6px' : 0,
                  boxSizing: 'border-box',
                  overflow: 'hidden',
                }}
              >
                <span style={{ fontSize: Math.min(15, ch * 0.4), fontWeight: ev ? 700 : 450, color: ev ? ramp.ink : col === 0 ? theme.color.negative : theme.color.inkSoft }}>{day}</span>
                {ev && big ? <span style={{ fontSize: 11.5, color: ramp.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{ev[0]}</span> : null}
              </div>
            </div>
          );
        })}
      </div>
    </WidgetFrame>
  );
}

// ── 이미지: 업로드한 이미지(data URL). 제목 없이 꽉 채우는 frame variant ──
export function ImageWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'image'>>) {
  const d = widget.data;
  const ramp = theme.palette[widget.style.color];
  const bleed = widget.variant === 'bleed';
  const img = d.src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={d.src} alt={d.caption || widget.title} style={{ width: '100%', height: '100%', objectFit: d.fit, display: 'block', borderRadius: bleed ? 0 : theme.radius.inner }} />
  ) : (
    <div style={{ width: '100%', height: '100%', borderRadius: theme.radius.inner, display: 'grid', placeItems: 'center', background: `linear-gradient(135deg, ${ramp.soft}, ${theme.color.track})`, color: theme.color.muted, fontSize: 14 }}>
      인스펙터에서 이미지를 올리세요
    </div>
  );
  if (bleed) {
    return (
      <div style={{ position: 'absolute', inset: 0, borderRadius: theme.radius.widget, overflow: 'hidden', boxShadow: theme.shadow.widget, background: theme.color.surface }}>
        {img}
        {d.caption ? (
          <div style={{ position: 'absolute', left: 16, bottom: 16, right: 16, padding: '10px 14px', borderRadius: 12, background: 'rgba(15,18,28,0.55)', backdropFilter: 'blur(8px)', color: '#fff', fontSize: 14.5, fontWeight: 550 }}>{d.caption}</div>
        ) : null}
      </div>
    );
  }
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: `6px 0 ${d.caption ? 28 : 0}px 0` }}>{img}</div>
      {d.caption ? <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, fontSize: 13.5, color: theme.color.muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.caption}</div> : null}
    </WidgetFrame>
  );
}
