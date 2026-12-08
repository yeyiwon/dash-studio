'use client';
// Workspace Mode — 완성한 대시보드를 실제 업무 화면으로 쓴다. 편집 도구 없이, 같은 프로젝트·같은 렌더러.
// 위젯을 누르면 그 위젯의 실제 값(연결된 데이터 포함)을 보여주고, 체크리스트·메모는 여기서 바로 고친다.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DataSource, Project, WidgetInstance } from '@/shared-types';
import { useProjectStore } from '@/project-store/store';
import { DashboardRenderer } from '@/dashboard-renderer/DashboardRenderer';
import { resolveView } from '@/canvas';
import { boundWidget, groupRows } from '@/data-engine';
import { getDefinition } from '@/widgets/registry';
import { BASIS_LABEL, deltaOf, fmtDelta, formatFull } from '@/widgets/format';
import { statusWord, varianceRows } from '@/widgets/report';
import { waterfallBars } from '@/widgets/business';
import { useFitScale } from './CanvasView';
import { IconChevronLeft, IconClose } from './icons';

const NO_SOURCES: DataSource[] = [];

export function WorkspaceMode() {
  const project = useProjectStore((s) => s.project);
  const st = useProjectStore.getState();
  const view = useMemo(() => resolveView(project, 'edit'), [project]);
  const ref = useRef<HTMLDivElement>(null);
  const scale = useFitScale(ref, view.output.width, view.output.height, 36);
  const [openId, setOpenId] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || useProjectStore.getState().dataStudio.open) return;
      if (openId) setOpenId(null);
      else st.setWorkspaceMode(false);
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [openId, st]);
  const widget = project.widgets.find((w) => w.id === openId) ?? null;

  const fullscreen = () => {
    const el = document.documentElement;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => st.notify('이 브라우저에서는 전체 화면을 쓸 수 없습니다.'));
  };

  return (
    <div className="ds-work" role="dialog" aria-label="Workspace" data-testid="workspace-mode">
      <header className="ds-work-bar">
        <button className="ds-back" onClick={() => st.setWorkspaceMode(false)} data-testid="exit-workspace" title="편집으로 돌아가기 (Esc)">
          <IconChevronLeft /> <span>편집</span>
        </button>
        <b className="title">{project.dashboard.title || project.name}</b>
        <span className="meta">{now.toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' })}</span>
        <span className="spacer" />
        <button className="ds-btn ghost" onClick={() => st.openDataStudio()} data-testid="workspace-refresh" title="데이터 표를 고치거나 새 파일로 교체합니다">
          데이터 갱신
        </button>
        <button className="ds-btn ghost" onClick={fullscreen} data-testid="workspace-fullscreen">
          전체 화면
        </button>
        <button className="ds-btn ghost" onClick={() => (st.setWorkspaceMode(false), st.setCaptureMode(true))} data-testid="workspace-capture">
          캡처
        </button>
      </header>
      <div className="ds-work-stage" ref={ref}>
        <div style={{ width: view.output.width * scale, height: view.output.height * scale }} className="ds-work-sheet" data-testid="workspace-sheet">
          <div style={{ width: view.output.width, height: view.output.height, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
            <DashboardRenderer project={project} view={view} mode="workspace" onSelect={(id) => setOpenId(id)} />
          </div>
        </div>
      </div>
      {widget ? <Detail key={widget.id} project={project} widget={widget} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}

/** 위젯 상세: 실제 값(연결된 데이터면 계산된 값)과 위젯별 조작 */
function Detail({ project, widget, onClose }: { project: Project; widget: WidgetInstance; onClose(): void }) {
  const sources = project.dataSources ?? NO_SOURCES;
  const st = useProjectStore.getState();
  const w = boundWidget(widget, sources);
  const def = getDefinition(w.type);
  const d = w.data as unknown as Record<string, unknown>;
  const unit = w.style.currencyUnit;
  const kind = (d.kind as 'currency' | 'percent' | 'count') ?? 'count';
  const fmt = (v: unknown) => (typeof v === 'number' ? formatFull(v, kind, unit, String(d.countSuffix ?? '')) : v === null || v === undefined ? '—' : String(v));
  const src = w.binding ? sources.find((s) => s.id === w.binding!.sourceId) : undefined;
  const skipped = src && w.binding ? groupRows(src, w.binding).skipped : 0;

  let body: React.ReactNode = null;
  if (w.type === 'checklist') {
    const items = d.items as { text: string; done: boolean }[];
    const done = items.filter((i) => i.done).length;
    body = (
      <>
        <p className="sum">
          {done} / {items.length} 완료
        </p>
        <ul className="ds-work-checks">
          {items.map((it, i) => (
            <li key={i}>
              <label>
                <input type="checkbox" checked={it.done} onChange={(e) => st.updateWidgetData(w.id, { items: items.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)) })} data-testid={`ws-check-${i}`} />
                <span>{it.text}</span>
              </label>
            </li>
          ))}
        </ul>
      </>
    );
  } else if (w.type === 'text') {
    body = (
      <label className="ds-work-memo">
        <span>메모 (바로 저장됩니다)</span>
        <textarea value={String(d.text ?? '')} onChange={(e) => st.updateWidgetData(w.id, { text: e.target.value }, `${w.id}:ws-memo`)} rows={8} data-testid="ws-memo" />
      </label>
    );
  } else if (w.type === 'calendar') {
    const evs = (d.events as { label: string; value: number }[]) ?? [];
    body = (
      <table className="ds-work-table">
        <thead>
          <tr>
            <th>날짜</th>
            <th>일정</th>
          </tr>
        </thead>
        <tbody>
          {[...evs].sort((a, b) => a.value - b.value).map((e, i) => (
            <tr key={i}>
              <td>
                {String(d.year)}.{String(d.month).padStart(2, '0')}.{String(e.value).padStart(2, '0')}
              </td>
              <td>{e.label}</td>
            </tr>
          ))}
          {!evs.length ? (
            <tr>
              <td colSpan={2}>등록된 일정이 없습니다</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    );
  } else {
    const { columns, rows } = detailTable(w, fmt);
    body = rows.length ? (
      <table className="ds-work-table" data-testid="ws-detail-table">
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={i}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    ) : (
      <p className="sum">이 위젯에는 표로 볼 값이 없습니다.</p>
    );
  }

  return (
    <aside className="ds-work-detail" role="dialog" aria-label={`${w.title} 상세`} data-testid="workspace-detail">
      <header>
        <div>
          <span>{def.label}</span>
          <h3>{w.title}</h3>
        </div>
        <button className="ds-icon" onClick={onClose} aria-label="닫기" data-testid="ws-detail-close">
          <IconClose />
        </button>
      </header>
      <div className="src">
        {src ? (
          <>
            데이터: <b>{src.name}</b> · {src.rows.length}행 · {new Date(src.updatedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 갱신
            {skipped ? <em> · 해석하지 못한 값 {skipped}개 제외</em> : null}
          </>
        ) : (
          '직접 입력한 값'
        )}
      </div>
      <div className="body">{body}</div>
      <footer>
        {src ? (
          <button className="ds-btn" onClick={() => st.openDataStudio(src.id)} data-testid="ws-open-source">
            데이터 표 열기
          </button>
        ) : null}
        <button className="ds-btn" onClick={() => (st.setWorkspaceMode(false), st.select(w.id))}>
          편집에서 열기
        </button>
      </footer>
    </aside>
  );
}

/** 위젯이 실제로 그리는 값을 표로 (그래프 상세) */
export function detailTable(w: WidgetInstance, fmt: (v: unknown) => string): { columns: string[]; rows: string[][] } {
  const d = w.data as unknown as Record<string, unknown>;
  switch (w.type) {
    case 'kpi': {
      const dl = deltaOf(d.value as number, d.previous as number | null, d.kind as 'count');
      const basis = BASIS_LABEL[(d.basis as keyof typeof BASIS_LABEL) ?? 'mom'];
      const rows = [
        ['현재', fmt(d.value)],
        [basis, fmt(d.previous)],
        ['증감', dl ? `${dl.amount >= 0 ? '+' : '−'}${fmtDelta(dl)}` : '비교 불가'],
      ];
      return { columns: ['항목', '값'], rows: [...rows, ...((d.series as { label: string; value: number }[]) ?? []).map((p) => [p.label, fmt(p.value)])] };
    }
    case 'treemap': {
      const ss = d.series as { label: string; value: number }[];
      const total = ss.reduce((a, s) => a + Math.max(0, s.value), 0);
      return { columns: ['항목', '값', '비중'], rows: ss.map((s) => [s.label, fmt(s.value), total && s.value > 0 ? `${((s.value / total) * 100).toFixed(1)}%` : '—']) };
    }
    case 'waterfall':
      return { columns: ['항목', '증감', '누적'], rows: waterfallBars(d.items as never).map((b) => [b.label, b.kind === 'total' ? '합계' : `${b.delta >= 0 ? '+' : '−'}${fmt(Math.abs(b.delta))}`, fmt(b.to)]) };
    case 'combo': {
      const cols = d.columns as string[];
      const rs = d.rows as { label: string; values: number[] }[];
      const lk = (d.lineKind as 'count') ?? 'count';
      return { columns: ['', ...rs.map((r) => r.label)], rows: cols.map((c, i) => [c, fmt(rs[0]?.values[i]), rs[1] ? formatFull(rs[1].values[i], lk, w.style.currencyUnit) : '']) };
    }
    case 'status':
      return { columns: ['항목', '값', '상태'], rows: (d.items as { label: string; value: string; status: string }[]).map((i) => [i.label, i.value, ({ ok: '정상', warn: '주의', risk: '위험', off: '중지' } as Record<string, string>)[i.status]]) };
    case 'area':
    case 'bar':
      return { columns: ['항목', '값'], rows: (d.series as { label: string; value: number }[]).map((p) => [p.label, fmt(p.value)]) };
    case 'donut': {
      const segs = d.segments as { label: string; value: number }[];
      const total = segs.reduce((a, s) => a + Math.max(0, s.value), 0);
      return { columns: ['항목', '값', '비율'], rows: [...segs.map((s) => [s.label, fmt(s.value), total ? `${((s.value / total) * 100).toFixed(1)}%` : '—']), ['합계', fmt(total), '100%']] };
    }
    case 'line':
    case 'stacked':
    case 'heatmap': {
      const cols = d.columns as string[];
      const rs = d.rows as { label: string; values: number[] }[];
      return { columns: ['', ...rs.map((r) => r.label)], rows: cols.map((c, i) => [c, ...rs.map((r) => fmt(r.values[i]))]) };
    }
    case 'gauge':
      return { columns: ['항목', '값'], rows: [['진행률', `${d.percent}%`]] };
    case 'progress': {
      const cur = d.current as number;
      const tg = d.target as number;
      return { columns: ['항목', '값'], rows: [['현재', String(cur.toLocaleString('ko-KR'))], ['목표', String(tg.toLocaleString('ko-KR'))], ['달성률', tg > 0 ? `${((cur / tg) * 100).toFixed(1)}%` : '—']] };
    }
    case 'variance': {
      const rows = varianceRows(d.items as never, d.polarity as 'up-good');
      return {
        columns: ['항목', '실적', String(d.planLabel || '계획'), '차이', '상태'],
        rows: rows.map((r) => [r.label, fmt(r.actual), fmt(r.plan), r.diff === null ? '—' : `${r.diff >= 0 ? '+' : '−'}${fmt(Math.abs(r.diff))}`, statusWord(r.status, d.polarity as 'up-good')]),
      };
    }
    case 'table':
    case 'timeline':
      return { columns: d.columns as string[], rows: d.rows as string[][] };
    case 'insight':
      return { columns: ['상태', '내용'], rows: (d.items as { level: string; text: string }[]).map((i) => [{ good: '긍정', info: '참고', warn: '주의', risk: '위험' }[i.level] ?? i.level, i.text]) };
    default:
      return { columns: [], rows: [] };
  }
}
