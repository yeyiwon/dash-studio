'use client';
// 디자인 선택: 지금 프로젝트(실제 위젯·데이터)를 실제 렌더러로 그려 비교한다.
// 레이아웃 틀(배치·위계)과 테마(색·재질·글꼴)는 따로 고르고 자유롭게 조합한다.
import { useMemo, useState } from 'react';
import type { Project } from '@/shared-types';
import { useProjectStore } from '@/project-store/store';
import { LAYOUT_PRESETS, presetLayout } from '@/layout-engine/presets';
import { RECOMMENDATIONS, recommendLayouts } from '@/layout-engine/intelligent';
import { DENSITIES, DESIGN_PRESETS, DESIGN_THEMES, currentStyle } from '@/theme-engine';
import { editArea, editLayout } from '@/canvas';
import { Thumb } from '@/studio/Thumb';
import { IconClose } from './icons';

type Tab = 'layout' | 'theme' | 'density';

/** 목적별 추천 7종(앞) + 기존 테마 */
const ALL_THEMES = [
  ...DESIGN_PRESETS.map((p) => ({ key: `preset-${p.id}`, testId: `theme-preset-${p.id}`, label: p.label, purpose: p.purpose, description: p.description, style: p.style })),
  ...DESIGN_THEMES.map((t) => ({ key: t.id, testId: `theme-${t.id}`, label: t.label, purpose: '', description: t.description, style: t.style })),
];

export function DesignStudio({ onClose }: { onClose(): void }) {
  const project = useProjectStore((s) => s.project);
  const st = useProjectStore.getState();
  const [tab, setTab] = useState<Tab>('layout');
  const [overwrite, setOverwrite] = useState(false);
  const style = currentStyle(project.dashboard);
  const fixed = project.widgets.filter((w) => w.placement?.pin || w.placement?.lockSize).length;
  const custom = project.widgets.filter((w) => (w.style.design && w.style.design !== 'auto') || (w.style.material && w.style.material !== 'auto'));
  const locked = custom.filter((w) => w.style.locked).length;

  const layouts = useMemo(
    () =>
      LAYOUT_PRESETS.map((p) => {
        const r = presetLayout(project.widgets, p.id, editArea(project), project.layoutMode);
        return { ...p, preview: r.layout ? ({ ...project, layout: r.layout } as Project) : null, reason: r.reason };
      }),
    [project],
  );
  // 배치 추천: 같은 위젯·데이터로 실제로 다른 배치 6가지 (크기·위계·묶음이 달라진다)
  const recs = useMemo(() => {
    const list = recommendLayouts(project.widgets, project.layoutMode, editArea(project));
    const key = (items: Project['layout']['items']) => [...items].sort((a, b) => a.widgetId.localeCompare(b.widgetId)).map((i) => `${i.widgetId}:${i.x},${i.y},${i.w},${i.h}`).join('|');
    const cur = key(project.layout.items);
    return RECOMMENDATIONS.map((r) => {
      const hit = list.find((x) => x.id === r.id);
      return { ...r, hit, preview: hit ? ({ ...project, widgets: hit.widgets, layout: hit.layout } as Project) : null, current: !!hit && key(hit.layout.items) === cur };
    });
  }, [project]);
  const themedList = useMemo(() => ALL_THEMES.map((t) => themed(t)), [project, overwrite]); // eslint-disable-line react-hooks/exhaustive-deps
  const denseList = useMemo(() => DENSITIES.map((d) => dense(d.gap, d.id)), [project]); // eslint-disable-line react-hooks/exhaustive-deps
  function themed(t: (typeof ALL_THEMES)[number]): Project {
    const p: Project = { ...project, dashboard: { ...project.dashboard, style: { ...style, material: 'auto', ...t.style, canvas: style.canvas } } };
    const widgets = overwrite ? p.widgets.map((w) => (w.style.locked ? w : { ...w, style: { ...w.style, design: undefined, material: undefined } })) : p.widgets;
    const q = { ...p, widgets } as Project;
    return { ...q, layout: editLayout(q, { prev: project.layout, keepSizes: true }) };
  }
  function dense(gap: number, density: (typeof DENSITIES)[number]['id']): Project {
    const p: Project = { ...project, dashboard: { ...project.dashboard, style: { ...style, gap, density } } };
    return { ...p, layout: editLayout(p, { prev: project.layout, keepSizes: true }) };
  }
  const isTheme = (t: (typeof ALL_THEMES)[number]) => t.style.background === style.background && t.style.collection === style.collection && t.style.radius === style.radius && (t.style.material ?? 'auto') === (style.material ?? 'auto');

  return (
    <div className="ds-design-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="ds-design" role="dialog" aria-label="디자인" data-testid="design-studio">
        <header>
          <h2>디자인</h2>
          <nav role="tablist">
            {(
              [
                ['layout', '레이아웃 틀', '정보의 배치와 위계'],
                ['theme', '테마', '색 · 재질 · 숫자'],
                ['density', '밀도', '간격과 여백'],
              ] as const
            ).map(([id, label, sub]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} data-testid={`design-tab-${id}`}>
                <b>{label}</b>
                <span>{sub}</span>
              </button>
            ))}
          </nav>
          <button className="ds-icon" onClick={onClose} aria-label="닫기" data-testid="design-close">
            <IconClose />
          </button>
        </header>

        {tab === 'layout' ? (
          <>
            <p className="ds-design-note">
              지금 위젯 {project.widgets.length}개와 데이터로 그린 실제 미리보기입니다. 위젯을 더하거나 빼지 않고, 디자인·데이터는 그대로 둡니다.
              {fixed ? <b> 고정한 위젯 {fixed}개가 있어 틀을 적용하려면 고정을 먼저 풀어야 합니다.</b> : null}
            </p>
            <h4 className="ds-design-h">추천 배치</h4>
            <div className="ds-design-grid" data-testid="recommendations">
              {recs.map((r) => (
                <button
                  key={r.id}
                  className="ds-design-card"
                  disabled={!r.preview || fixed > 0 || !!r.hit?.duplicateOf}
                  aria-pressed={r.current}
                  onClick={() => st.applyRecommendation(r.id)}
                  data-testid={`recommend-${r.id}`}
                  title={!r.preview ? '지금 위젯으로는 이 배치를 만들 수 없습니다' : r.hit?.duplicateOf ? '다른 추천과 같은 배치입니다' : undefined}
                >
                  {r.preview ? <Thumb project={r.preview} eager /> : <div className="ds-design-na">지금 위젯으로는 만들 수 없는 배치</div>}
                  <b>
                    {r.label}
                    {r.current ? <em>지금 배치</em> : r.hit?.duplicateOf ? <em>{RECOMMENDATIONS.find((x) => x.id === r.hit!.duplicateOf)?.label}과 같음</em> : null}
                  </b>
                  <span>{r.description}</span>
                </button>
              ))}
            </div>
            <h4 className="ds-design-h">보고서 틀</h4>
            <div className="ds-design-grid">
              {layouts.map((l) => (
                <button
                  key={l.id}
                  className="ds-design-card"
                  disabled={!l.preview || fixed > 0}
                  aria-pressed={project.layoutPreset === l.id}
                  onClick={() => st.applyLayoutPreset(l.id)}
                  data-testid={`layout-preset-${l.id}`}
                  title={l.reason}
                >
                  {l.preview ? <Thumb project={l.preview} eager /> : <div className="ds-design-na">{l.reason}</div>}
                  <b>
                    {l.label} <em>{l.purpose}</em>
                  </b>
                  <span>{l.description}</span>
                </button>
              ))}
            </div>
          </>
        ) : null}

        {tab === 'theme' ? (
          <>
            <div className="ds-design-note">
              <label className="ds-check inline">
                <input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} data-testid="theme-overwrite" />
                <span>개별로 고른 위젯 디자인도 바꾸기</span>
              </label>
              <span role={overwrite && custom.length - locked ? 'alert' : undefined}>
                {custom.length
                  ? overwrite
                    ? `위젯 ${custom.length - locked}개의 개별 디자인을 덮어씁니다${locked ? ` · 디자인 고정 ${locked}개는 유지` : ''}.`
                    : `개별 디자인을 고른 위젯 ${custom.length}개는 그대로 둡니다.`
                  : '모든 위젯이 캔버스 테마를 따릅니다.'}
              </span>
            </div>
            <div className="ds-design-grid">
              {ALL_THEMES.map((t, i) => (
                <button key={t.key} className="ds-design-card" aria-pressed={isTheme(t)} onClick={() => st.applyTheme({ material: 'auto', ...t.style, collection: t.style.collection! }, overwrite)} data-testid={t.testId}>
                  <Thumb project={themedList[i]} eager />
                  <b>
                    {t.label}
                    {t.purpose ? <em>{t.purpose}</em> : null}
                  </b>
                  <span>{t.description}</span>
                </button>
              ))}
            </div>
          </>
        ) : null}

        {tab === 'density' ? (
          <>
            <p className="ds-design-note">위젯 안의 글자·여백·그래프 요소 크기와 위젯 간격을 함께 바꿉니다. 최소 가독 크기 아래로는 줄이지 않고, 위젯이 들어가지 않으면 적용하지 않습니다.</p>
            <div className="ds-design-grid three">
              {DENSITIES.map((d) => (
                <button key={d.id} className="ds-design-card" aria-pressed={(style.density ?? 'balanced') === d.id} onClick={() => st.applyTheme({ gap: d.gap, density: d.id, material: style.material, collection: style.collection ?? 'pearl' }, false)} data-testid={`density-${d.id}`}>
                  <Thumb project={denseList[DENSITIES.indexOf(d)]} eager />
                  <b>
                    {d.label} <em>글자 {Math.round(d.scale * 100)}% · 간격 {d.gap}px</em>
                  </b>
                  <span>{d.hint}</span>
                </button>
              ))}
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}
