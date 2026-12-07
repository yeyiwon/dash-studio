'use client';
import { useProjectStore } from '@/project-store/store';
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
