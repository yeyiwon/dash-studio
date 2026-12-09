'use client';
import { useEffect, useRef, useState } from 'react';
import { useProjectStore } from '@/project-store/store';
import { TEMPLATES, blankWith } from '@/project-store/templates';
import { DESIGN_PRESETS } from '@/theme-engine';
import type { LayoutMode } from '@/shared-types';
import { IconChevronLeft, IconCapture, IconDownload, IconPalette, IconCheck, IconPlay, IconTable, LogoMark } from './icons';
import { useWorkspace, createFrom } from '@/persistence/workspace';
import { download, listTemplates, makeBackup, safeName, saveTemplate, uid, type TemplateRecord } from '@/persistence';

export const LAYOUT_LABEL: Record<LayoutMode, string> = { balanced: '균형', hero: '강조', compact: '밀집' };

export function Toolbar({ onExport, exporting }: { onExport: () => void; exporting: boolean }) {
  const name = useProjectStore((s) => s.project.name);
  const { setProjectName, setCaptureMode } = useProjectStore.getState();

  return (
    <header className="ds-top">
      <button className="ds-back icon" onClick={() => useWorkspace.getState().goStudio()} title="내 프로젝트로 돌아가기" aria-label="내 프로젝트로 돌아가기" data-testid="go-studio">
        <IconChevronLeft />
      </button>
      <div className="ds-brand">
        <LogoMark />
        <b className="hide-narrow">DASH STUDIO</b>
      </div>
      <NewMenu />
      <ProjectMenu />
      <span className="ds-divider hide-narrow" />
      <input
        className="ds-name hide-narrow"
        aria-label="프로젝트 이름"
        value={name}
        onChange={(e) => setProjectName(e.target.value)}
        data-testid="project-name"
      />
      <SaveStatus />
      <span className="spacer" />
      <div className="group tools" role="toolbar" aria-label="작업 공간">
        <button className="ds-btn ghost" onClick={() => useProjectStore.getState().openDataStudio()} data-testid="open-data-studio" title="데이터 — 표에 직접 입력하거나 엑셀·CSV 가져오기">
          <IconTable /> <span className="hide-narrow">데이터</span>
        </button>
        <button className="ds-btn ghost" onClick={() => window.dispatchEvent(new CustomEvent('ds:open-design'))} data-testid="open-design" title="레이아웃 틀 · 테마 · 밀도">
          <IconPalette /> <span className="hide-narrow">디자인</span>
        </button>
        <button className="ds-btn ghost" onClick={() => window.dispatchEvent(new Event('ds:toggle-check'))} data-testid="open-check" title="디자인 점검 — 작은 글자·흐린 색·잘린 내용·단위·배치를 확인">
          <IconCheck /> <span className="hide-narrow">점검</span>
        </button>
        <button className="ds-btn ghost" onClick={() => useProjectStore.getState().setWorkspaceMode(true)} data-testid="enter-workspace" title="크게 보기 — 편집 도구 없이 화면만 크게 보고, 할 일 체크·메모는 그대로 사용">
          <IconPlay /> <span className="hide-narrow">크게 보기</span>
        </button>
        <button className="ds-btn ghost" onClick={() => setCaptureMode(true)} data-testid="enter-capture" title="다운로드 — 비율·해상도를 고르고 PNG·JPG·PDF·PPT로 저장">
          <IconCapture /> <span className="hide-narrow">다운로드</span>
        </button>
      </div>
      <button className="ds-btn primary" onClick={onExport} disabled={exporting} data-testid="export-png" title="편집 화면 그대로 PNG로 바로 저장">
        <IconDownload /> {exporting ? '저장 중…' : 'PNG 바로 저장'}
      </button>
    </header>
  );
}

function SaveStatus() {
  const save = useWorkspace((s) => s.save);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);
  const label =
    save.state === 'saving' ? '저장 중…' : save.state === 'error' ? '저장 실패' : save.state === 'saved' ? '이 브라우저에 저장됨' : '';
  return (
    <span className={`ds-save ${save.state}`} role={save.state === 'error' ? 'alert' : 'status'} title={save.message ?? (save.at ? new Date(save.at).toLocaleString('ko-KR') : '')} data-testid="save-status" data-state={save.state}>
      <i aria-hidden />
      {label}
      {save.state === 'error' && save.message ? <em> — {save.message}</em> : null}
    </span>
  );
}

function useMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  return { open, setOpen, ref };
}

/** 새로 만들기: 언제나 새 프로젝트로 만든다. 지금 프로젝트는 그대로 저장되어 남는다 */
function NewMenu() {
  const { open, setOpen, ref } = useMenu();
  const [mine, setMine] = useState<TemplateRecord[]>([]);
  useEffect(() => {
    if (open) listTemplates().then(setMine, () => setMine([]));
  }, [open]);
  return (
    <div className="ds-new hide-narrow" ref={ref}>
      <button className="ds-btn ghost" aria-expanded={open} onClick={() => setOpen((v) => !v)} data-testid="new-menu">
        새로 만들기
      </button>
      {open ? (
        <div className="menu" role="menu">
          <div className="blank-designs" role="group" aria-label="빈 대시보드 디자인">
            <h4>빈 대시보드 · 목적별 디자인</h4>
            <div>
              {DESIGN_PRESETS.map((d) => (
                <button
                  key={d.id}
                  role="menuitem"
                  title={`${d.purpose} — ${d.description}`}
                  onClick={() => {
                    void useWorkspace.getState().create({ ...blankWith(d.id), id: uid('p') });
                    setOpen(false);
                  }}
                  data-testid={`blank-${d.id}`}
                >
                  <i className={`sw sw-${d.id}`} aria-hidden />
                  {d.purpose}
                </button>
              ))}
            </div>
          </div>
          <h4>템플릿</h4>
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              role="menuitem"
              onClick={() => {
                void useWorkspace.getState().create({ ...t.make(), id: uid('p') });
                setOpen(false);
              }}
              data-testid={`template-${t.id}`}
            >
              <b>{t.label}</b>
              <span>{t.description}</span>
            </button>
          ))}
          {mine.length ? <h4>내 템플릿</h4> : null}
          {mine.map((t) => (
            <button key={t.id} role="menuitem" onClick={() => (void createFrom(t.project, t.name), setOpen(false))} data-testid="menu-user-template">
              <b>{t.name}</b>
              <span>위젯 {t.project.widgets.length} · 데이터 {t.project.dataSources?.length ?? 0}</span>
            </button>
          ))}
          <p>새 프로젝트로 열립니다 · 지금 프로젝트는 내 프로젝트에 저장되어 있습니다</p>
        </div>
      ) : null}
    </div>
  );
}

function ProjectMenu() {
  const { open, setOpen, ref } = useMenu();
  const run = (fn: () => unknown) => () => (fn(), setOpen(false));
  const p = () => useProjectStore.getState().project;
  return (
    <div className="ds-new hide-narrow" ref={ref}>
      <button className="ds-btn ghost" aria-expanded={open} onClick={() => setOpen((v) => !v)} data-testid="project-menu">
        프로젝트
      </button>
      {open ? (
        <div className="menu" role="menu">
          <button role="menuitem" onClick={run(() => createFrom(p()))} data-testid="menu-duplicate">
            <b>복제해서 열기</b>
            <span>데이터까지 복사한 독립된 새 프로젝트</span>
          </button>
          <button
            role="menuitem"
            onClick={run(async () => {
              try {
                await saveTemplate(p(), p().name);
                useProjectStore.getState().notify(`‘${p().name}’를 내 템플릿에 저장했습니다`);
              } catch (e) {
                useProjectStore.getState().notify(`템플릿 저장 실패 — ${e instanceof Error ? e.message : String(e)}`);
              }
            })}
            data-testid="menu-save-template"
          >
            <b>템플릿으로 저장</b>
            <span>디자인·배치·데이터 구조를 재사용</span>
          </button>
          <button role="menuitem" onClick={run(() => download(`${safeName(p().name)}.dashstudio.json`, JSON.stringify(makeBackup([p()]))))} data-testid="menu-backup">
            <b>JSON 백업 내보내기</b>
            <span>내 프로젝트의 ‘백업 불러오기’로 복원</span>
          </button>
          <button role="menuitem" onClick={run(() => useWorkspace.getState().goStudio())}>
            <b>내 프로젝트</b>
            <span>모든 프로젝트 보기</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
