'use client';
import { useEffect, useRef, useState } from 'react';
import { useProjectStore } from '@/project-store/store';
import { TEMPLATES } from '@/project-store/templates';
import type { LayoutMode } from '@/shared-types';
import { IconCapture, IconDownload, LogoMark } from './icons';

export const LAYOUT_LABEL: Record<LayoutMode, string> = { balanced: '균형', hero: '강조', compact: '밀집' };

export function Toolbar({ onExport, exporting }: { onExport: () => void; exporting: boolean }) {
  const name = useProjectStore((s) => s.project.name);
  const { setProjectName, setCaptureMode } = useProjectStore.getState();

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
      <span className="spacer" />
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
