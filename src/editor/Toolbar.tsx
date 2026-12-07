'use client';
import { useEffect, useRef, useState } from 'react';
import { useProjectStore } from '@/project-store/store';
import { TEMPLATES } from '@/project-store/templates';
import type { LayoutMode } from '@/shared-types';
import { IconCapture, IconDownload, IconRedo, IconUndo, LogoMark } from './icons';

export const LAYOUT_LABEL: Record<LayoutMode, string> = { balanced: '균형', hero: '강조', compact: '밀집' };

export function Toolbar({ onExport, exporting }: { onExport: () => void; exporting: boolean }) {
  const name = useProjectStore((s) => s.project.name);
  const mode = useProjectStore((s) => s.project.layoutMode);
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);
  const { setProjectName, undo, redo, setLayoutMode, setCaptureMode } = useProjectStore.getState();

  return (
    <header className="ds-top">
      <div className="ds-brand">
        <LogoMark />
        <div style={{ display: 'grid', lineHeight: 1.15 }}>
          <b>DASH STUDIO</b>
          <small className="hide-narrow">From data to design.</small>
        </div>
      </div>
      <NewMenu />
      <span className="ds-divider hide-narrow" />
      <input
        className="ds-name hide-narrow"
        aria-label="프로젝트 이름"
        value={name}
        onChange={(e) => setProjectName(e.target.value)}
        data-testid="project-name"
      />
      <div className="group hide-narrow">
        <button className="ds-icon" onClick={undo} disabled={!canUndo} title="실행 취소 (⌘Z)" aria-label="실행 취소" data-testid="undo">
          <IconUndo />
        </button>
        <button className="ds-icon" onClick={redo} disabled={!canRedo} title="다시 실행 (⇧⌘Z)" aria-label="다시 실행" data-testid="redo">
          <IconRedo />
        </button>
      </div>
      <span className="spacer" />
      <div className="group hide-narrow" role="group" aria-label="자동 배치">
        <span className="label">자동 배치</span>
        <div className="ds-seg">
          {(Object.keys(LAYOUT_LABEL) as LayoutMode[]).map((m) => (
            <button key={m} aria-pressed={mode === m} onClick={() => setLayoutMode(m)} data-testid={`layout-${m}`}>
              {LAYOUT_LABEL[m]}
            </button>
          ))}
        </div>
        <button
          className="ds-btn ghost"
          onClick={() => useProjectStore.getState().autoArrange()}
          title="직접 바꾼 순서·크기·고정을 모두 풀고 처음부터 자동으로 배치합니다"
          data-testid="auto-arrange"
        >
          자동 정렬
        </button>
      </div>
      <span className="ds-divider hide-narrow" />
      <div className="group">
        <button className="ds-btn" onClick={() => setCaptureMode(true)} data-testid="enter-capture">
          <IconCapture /> 캡처 모드
        </button>
        <button className="ds-btn primary" onClick={onExport} disabled={exporting} data-testid="export-png">
          <IconDownload /> {exporting ? '출력 중…' : 'PNG 내보내기'}
        </button>
      </div>
    </header>
  );
}

/** 새로 만들기: 빈 화면 또는 템플릿. 바꾼 뒤에도 실행 취소로 되돌릴 수 있다 */
function NewMenu() {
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
  return (
    <div className="ds-new hide-narrow" ref={ref}>
      <button className="ds-btn" aria-expanded={open} onClick={() => setOpen((v) => !v)} data-testid="new-menu">
        새로 만들기
      </button>
      {open ? (
        <div className="menu" role="menu">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              role="menuitem"
              onClick={() => {
                useProjectStore.getState().loadProject(t.make());
                setOpen(false);
              }}
              data-testid={`template-${t.id}`}
            >
              <b>{t.label}</b>
              <span>{t.description}</span>
            </button>
          ))}
          <p>지금 화면은 실행 취소(⌘Z)로 되돌릴 수 있습니다</p>
        </div>
      ) : null}
    </div>
  );
}
