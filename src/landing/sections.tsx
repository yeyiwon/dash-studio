'use client';
import { useMemo, useState, type ReactNode } from 'react';
import type { CaptureRatioId, Project } from '@/shared-types';
import { TEMPLATES } from '@/project-store/templates';
import { COLLECTIONS } from '@/design-system';
import { PREVIEW_BG } from '@/editor/WidgetLibrary';
import { presetLayout, LAYOUT_PRESETS, type PresetId } from '@/layout-engine/presets';
import { editArea, resolveView } from '@/canvas';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import { MiniWidget, ScaledDashboard, type MiniSeed } from './parts';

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

export function UseCases({ limit, group, ids }: { limit?: number; group?: string; ids?: string[] }) {
  const src = ids ? ids.map((id) => TEMPLATES.find((t) => t.id === id)!) : group ? TEMPLATES.filter((t) => t.group === group) : CORE_TEMPLATES;
  const list = limit ? src.slice(0, limit) : src;
  return (
    <ul className={`ld-cases${ids ? ' three' : ''}`}>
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

/** 무료 이용 범위. 결제 기능은 없다 — 출시 예정 가격도 보여 주지 않는다(살 수 없는 것을 파는 것처럼 보이지 않게). */
export const FREE_NOW = [
  '위젯 25종, 그래프 디자인 96가지, 디자인 컬렉션 7종, 표면 재질 8가지',
  '템플릿과 활용 사례 전부',
  '자동 배치, 끌어서 자리 바꾸기, 크기·위치 고정',
  '엑셀·CSV 가져오기와 데이터 표 편집',
  'PNG·JPG·PDF·PowerPoint(PPTX) 출력, 4K·인쇄용 해상도 포함',
  '출력물 바닥글의 DASH STUDIO 표기 끄기',
];
export const FREE_NOTES = [
  { b: '가입·결제가 없습니다', t: '계정을 만들지 않고 씁니다. 결제 기능은 만들어져 있지 않습니다.' },
  { b: '베타 서비스입니다', t: '기능과 화면이 바뀔 수 있습니다. 이용 조건이 바뀌면 이 페이지에 먼저 적습니다.' },
  { b: '저장은 이 브라우저에', t: '프로젝트는 서버가 아니라 쓰는 기기의 브라우저에 저장됩니다. 다른 기기로 옮기려면 백업 파일을 쓰세요.' },
];

export function FreeScope() {
  return (
    <div className="ld-free" data-testid="free-scope">
      <section aria-labelledby="free-now">
        <h3 id="free-now">지금 무료로 쓰는 것</h3>
        <ul>
          {FREE_NOW.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <a className="ld-btn primary" href="/app?start">
          무료로 시작하기
        </a>
      </section>
      <section aria-labelledby="free-notes">
        <h3 id="free-notes">알아 둘 점</h3>
        <dl>
          {FREE_NOTES.map((n) => (
            <div key={n.b}>
              <dt>{n.b}</dt>
              <dd>{n.t}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

export const FEEDBACK_URL = 'https://github.com/yeyiwon/dash-studio/issues';

const FAQ: { q: string; a: ReactNode }[] = [
  { q: '정말 무료인가요?', a: '네. 지금 있는 모든 기능을 무료로 씁니다. 결제 기능은 만들어져 있지 않습니다.' },
  { q: '가입해야 하나요?', a: '아니요. 바로 만들기를 누르면 편집기가 열립니다. 계정이나 로그인이 없습니다.' },
  { q: '내 데이터는 어디로 가나요?', a: '엑셀·CSV와 이미지는 브라우저 안에서 읽고, 프로젝트는 이 기기의 브라우저 저장소에 둡니다. 서버나 외부 AI로 보내지 않습니다.' },
  { q: '다른 기기에서 이어서 하려면?', a: '내 프로젝트에서 백업 파일을 내려받아 다른 기기의 내 프로젝트에서 불러옵니다.' },
  { q: '휴대폰에서도 되나요?', a: '휴대폰에서는 소개 페이지와 템플릿을 둘러보고, 편집기에서 결과물을 미리 보고 이미지로 저장할 수 있습니다. 위젯을 넣고 배치하는 편집은 PC·태블릿처럼 넓은 화면에서 됩니다.' },
  {
    q: '오류를 찾았거나 제안이 있어요',
    a: (
      <>
        <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
          GitHub 이슈
        </a>
        에 남겨 주세요. 로그인한 GitHub 계정이 필요합니다. 회사 자료나 개인정보는 올리지 마세요.
      </>
    ),
  },
];

export function Faq() {
  return (
    <div className="ld-faq" data-testid="faq">
      {FAQ.map((f) => (
        <details key={f.q}>
          <summary>{f.q}</summary>
          <p>{f.a}</p>
        </details>
      ))}
    </div>
  );
}
