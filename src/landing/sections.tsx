'use client';
import { useMemo, useState } from 'react';
import type { CaptureRatioId, Project } from '@/shared-types';
import { TEMPLATES } from '@/project-store/templates';
import { COLLECTIONS } from '@/design-system';
import { PREVIEW_BG } from '@/editor/WidgetLibrary';
import { presetLayout, LAYOUT_PRESETS, type PresetId } from '@/layout-engine/presets';
import { editArea, resolveView } from '@/canvas';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import { MiniWidget, ScaledDashboard, type MiniSeed } from './parts';
import { PLANS } from '@/entitlements/plans';

export const CORE_TEMPLATES = TEMPLATES.filter((t) => !t.group);

/** 위젯 디자인 쇼케이스: 실제 위젯을 크기가 다른 칸에 놓는다 */
const SHOW: (MiniSeed & { span: 'wide' | 'square' | 'tall'; bw: number; bh: number })[] = [
  { type: 'kpi', variant: 'large', color: 'lime', design: 'chromatic', title: '이번 달 매출', span: 'square', bw: 340, bh: 300 },
  { type: 'area', variant: 'luminous', color: 'lime', design: 'orbital', title: '방문자 흐름', span: 'wide', bw: 680, bh: 300 },
  { type: 'progress', variant: 'waffle', color: 'teal', design: 'organic', title: '연간 목표', span: 'square', bw: 340, bh: 300 },
  { type: 'bar', variant: 'ranking', color: 'coral', design: 'swiss', title: '담당자별 매출', span: 'tall', bw: 340, bh: 620 },
  { type: 'waterfall', variant: 'classic', color: 'ice', design: 'modern', title: '손익 흐름', span: 'wide', bw: 680, bh: 300 },
  { type: 'donut', variant: 'radial', color: 'amethyst', design: 'pearl', title: '채널 구성', span: 'square', bw: 340, bh: 300 },
  { type: 'gauge', variant: 'precision', color: 'yellow', design: 'chromatic', title: '예산 집행', span: 'square', bw: 340, bh: 300 },
  { type: 'line', variant: 'dual', color: 'ice', design: 'pearl', title: '이번 주와 지난 주', span: 'wide', bw: 680, bh: 300 },
];

const addHref = (s: MiniSeed) => `/app?add=${s.type}&variant=${s.variant}&design=${s.design}&color=${s.color}`;

export function Showcase() {
  return (
    <div className="ld-show">
      {SHOW.map((s) => (
        <a key={`${s.type}-${s.variant}`} className={`ld-show-item ${s.span}`} href={addHref(s)} data-testid={`show-${s.type}`}>
          <MiniWidget seed={s} bw={s.bw} bh={s.bh} label={`${WIDGET_REGISTRY[s.type].variants.find((v) => v.id === s.variant)?.label} — ${COLLECTIONS.find((c) => c.id === s.design)?.label}`} />
          <span className="cap">
            <b>{WIDGET_REGISTRY[s.type].variants.find((v) => v.id === s.variant)?.label}</b>
            {COLLECTIONS.find((c) => c.id === s.design)?.label}
          </span>
        </a>
      ))}
    </div>
  );
}

/** 같은 위젯에 레이아웃 틀만 바꿔 본다 */
export function LayoutDemo() {
  const base = useMemo(() => TEMPLATES.find((t) => t.id === 'finance')!.make(), []);
  const [mode, setMode] = useState<'auto' | PresetId>('auto');
  const { project, reason } = useMemo(() => {
    if (mode === 'auto') return { project: base, reason: '' };
    const r = presetLayout(base.widgets, mode, editArea(base), base.layoutMode);
    return r.layout ? { project: { ...base, layout: r.layout } as Project, reason: '' } : { project: base, reason: r.reason ?? '' };
  }, [base, mode]);
  const info = mode === 'auto' ? '위젯의 중요도와 모양을 보고 빈 곳 없이 배치합니다.' : LAYOUT_PRESETS.find((p) => p.id === mode)!.description;
  return (
    <div className="ld-layout">
      <div className="ld-seg" role="radiogroup" aria-label="레이아웃 틀">
        {(['auto', ...LAYOUT_PRESETS.map((p) => p.id)] as const).map((id) => (
          <button key={id} role="radio" aria-checked={mode === id} onClick={() => setMode(id)} data-testid={`ld-layout-${id}`}>
            {id === 'auto' ? '자동 배치' : LAYOUT_PRESETS.find((p) => p.id === id)!.label}
          </button>
        ))}
      </div>
      <p className="ld-layout-info">{reason || info}</p>
      <div className="ld-frame">
        <ScaledDashboard project={project} animate label="같은 위젯을 다른 레이아웃 틀로 배치한 미리보기" />
      </div>
    </div>
  );
}

export function UseCases({ limit, group }: { limit?: number; group?: string }) {
  const src = group ? TEMPLATES.filter((t) => t.group === group) : CORE_TEMPLATES;
  const list = limit ? src.slice(0, limit) : src;
  return (
    <ul className="ld-cases">
      {list.map((t) => (
        <TemplateCard key={t.id} id={t.id} />
      ))}
    </ul>
  );
}

export function TemplateCard({ id }: { id: string }) {
  const t = TEMPLATES.find((x) => x.id === id)!;
  const project = useMemo(() => t.make(), [t]);
  const n = project.widgets.length;
  return (
    <li className="ld-case">
      <a href={`/app?template=${t.id}`} data-testid={`tpl-${t.id}`}>
        <div className={`ld-case-sheet ${t.id === 'blank' ? 'blank' : ''}`}>
          {t.id === 'blank' ? <span aria-hidden="true">+</span> : <ScaledDashboard project={project} label={`${t.label} 템플릿 미리보기`} />}
        </div>
        <div className="ld-case-text">
          <small>{t.audience}</small>
          <b>{t.label}</b>
          <span>{t.description}</span>
          <em>{t.id === 'blank' ? '빈 캔버스로 열기' : `위젯 ${n}개로 열기`}</em>
        </div>
      </a>
    </li>
  );
}

export function CollectionStrip() {
  return (
    <ul className="ld-cols">
      {COLLECTIONS.map((c) => (
        <li key={c.id}>
          <a href={`/collections#${c.id}`} className="ld-col" data-testid={`col-${c.id}`}>
            <div className="ld-col-stage" style={{ background: PREVIEW_BG[c.id] }}>
              <MiniWidget seed={{ ...c.showcase[0], design: c.id }} bw={360} bh={300} />
              <MiniWidget seed={{ ...c.showcase[1], design: c.id }} bw={360} bh={300} />
            </div>
            <b>{c.label}</b>
            <span>{c.description}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

const RATIOS: { id: CaptureRatioId; label: string }[] = [
  { id: '16:9', label: '발표 16:9' },
  { id: '4:3', label: '보고서 4:3' },
  { id: '1:1', label: '정사각 1:1' },
  { id: 'a4-portrait', label: 'A4 세로' },
];

export function CaptureDemo() {
  const base = useMemo(() => TEMPLATES.find((t) => t.id === 'sales')!.make(), []);
  const [ratio, setRatio] = useState<CaptureRatioId>('16:9');
  const project = useMemo(() => ({ ...base, capture: { ...base.capture, ratio } }), [base, ratio]);
  const view = useMemo(() => resolveView(project, 'capture'), [project]);
  return (
    <div className="ld-capture">
      <div className="ld-capture-side">
        <div className="ld-seg vertical" role="radiogroup" aria-label="출력 비율">
          {RATIOS.map((r) => (
            <button key={r.id} role="radio" aria-checked={ratio === r.id} onClick={() => setRatio(r.id)} data-testid={`ld-ratio-${r.id}`}>
              {r.label}
            </button>
          ))}
        </div>
        <dl className="ld-spec">
          <div>
            <dt>지금 크기</dt>
            <dd data-testid="ld-ratio-size">
              {view.output.width} × {view.output.height}px
            </dd>
          </div>
          <div>
            <dt>파일</dt>
            <dd>PNG, JPG, PDF, PPTX</dd>
          </div>
          <div>
            <dt>해상도</dt>
            <dd>기본, 4K, 인쇄용 300DPI</dd>
          </div>
        </dl>
      </div>
      <div className="ld-capture-out" style={{ maxWidth: view.output.height > view.output.width ? 420 : undefined }}>
        <ScaledDashboard project={project} view={view} animate label={`${RATIOS.find((r) => r.id === ratio)!.label} 비율로 다시 배치된 출력 미리보기`} />
      </div>
    </div>
  );
}

export function Pricing() {
  return (
    <div className="ld-price">
      {PLANS.map((p) => (
        <section key={p.id} className={`ld-plan ${p.status}`} aria-labelledby={`plan-${p.id}`} data-testid={`plan-${p.id}`}>
          <h3 id={`plan-${p.id}`}>{p.label}</h3>
          <p className="amt">
            <b>{p.priceLabel}</b>
            {p.cadence ? <span>{p.cadence}</span> : null}
          </p>
          <p className="desc">{p.description}</p>
          <ul>
            {p.includes.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          {p.status === 'available' ? (
            <a className="ld-btn primary" href="/app">
              무료로 만들기
            </a>
          ) : (
            <p className="soon" data-testid={`plan-${p.id}-soon`}>
              출시 예정이며 지금은 결제할 수 없습니다
            </p>
          )}
        </section>
      ))}
    </div>
  );
}
