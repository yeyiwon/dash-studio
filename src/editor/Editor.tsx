'use client';
import { useEffect, useState } from 'react';
import { useProjectStore } from '@/project-store/store';
import { usePngExport } from '@/export-engine/useExport';
import { Toolbar } from './Toolbar';
import { WidgetLibrary } from './WidgetLibrary';
import { CanvasView } from './CanvasView';
import { Inspector } from './Inspector';
import { CaptureMode } from './CaptureMode';
import { IconClose } from './icons';
import { DataStudio } from '@/data-studio/DataStudio';
import { DesignStudio } from './DesignStudio';
import { DesignCheck } from './DesignCheck';
import { WorkspaceMode } from './WorkspaceMode';

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

export function Editor() {
  const project = useProjectStore((s) => s.project);
  const libOpen = useProjectStore((s) => s.libraryOpen);
  const inspOpen = useProjectStore((s) => s.inspectorOpen);
  const capture = useProjectStore((s) => s.captureMode);
  const dataOpen = useProjectStore((s) => s.dataStudio.open);
  const workspace = useProjectStore((s) => s.workspaceMode);
  const [designOpen, setDesignOpen] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  useEffect(() => {
    const on = () => setCheckOpen((v) => !v);
    window.addEventListener('ds:toggle-check', on);
    return () => window.removeEventListener('ds:toggle-check', on);
  }, []);
  useEffect(() => {
    const on = () => setDesignOpen(true);
    window.addEventListener('ds:open-design', on);
    return () => window.removeEventListener('ds:open-design', on);
  }, []);
  const { status, start, dismiss, stage } = usePngExport(project);
  const exporting = status.state === 'working';
  const notice = useProjectStore((s) => s.notice);
  const [shownNotice, setShownNotice] = useState<typeof notice>(null);
  useEffect(() => {
    if (!notice) return;
    setShownNotice(notice);
    const t = setTimeout(() => setShownNotice((n) => (n?.at === notice.at ? null : n)), 4200);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useProjectStore.getState();
      const mod = e.metaKey || e.ctrlKey;
      if (s.dataStudio.open || s.workspaceMode) return; // 데이터 스튜디오·워크스페이스는 자체 단축키를 쓴다
      if (e.key === 'Escape') {
        if (s.captureMode) s.setCaptureMode(false);
        else s.select(null);
        return;
      }
      if (isTyping(e.target) || s.captureMode) return;
      if (mod && e.altKey && (e.code === 'KeyC' || e.code === 'KeyV')) {
        e.preventDefault();
        if (e.code === 'KeyC' && s.selectedId) s.copyStyle(s.selectedId);
        if (e.code === 'KeyV') s.pasteStyle(s.selectedIds.length ? s.selectedIds : s.selectedId ? [s.selectedId] : []);
        return;
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        const ids = s.project.widgets.map((w) => w.id);
        useProjectStore.setState({ selectedIds: ids, selectedId: ids[0] ?? null });
        return;
      }
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        s.redo();
      } else if (mod && e.key.toLowerCase() === 'd' && s.selectedId) {
        e.preventDefault();
        s.duplicateWidget(s.selectedId);
      } else if (!mod && e.key.toLowerCase() === 'v') {
        s.setTool('select');
      } else if (!mod && e.key.toLowerCase() === 'h') {
        s.setTool('hand');
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedId) {
        e.preventDefault();
        s.removeWidgets(s.selectedIds.length > 1 ? s.selectedIds : [s.selectedId]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (status.state !== 'done') return;
    const t = setTimeout(dismiss, 6000);
    return () => clearTimeout(t);
  }, [status, dismiss]);

  return (
    <div className="ds-app" data-lib={libOpen ? 'open' : 'closed'} data-insp={inspOpen ? 'open' : 'closed'}>
      {shownNotice ? (
        <div className="ds-notice" role="alert" data-testid="notice" key={shownNotice.at}>
          {shownNotice.text}
        </div>
      ) : null}
      <Toolbar onExport={() => start({ download: true, target: "edit" })} exporting={exporting} />
      <WidgetLibrary />
      <CanvasView />
      <Inspector />
      {capture ? <CaptureMode onExport={() => start({ download: true, target: "capture" })} exporting={exporting} /> : null}
      {workspace ? <WorkspaceMode /> : null}
      {dataOpen ? <DataStudio /> : null}
      {designOpen ? <DesignStudio onClose={() => setDesignOpen(false)} /> : null}
      {checkOpen ? <DesignCheck onClose={() => setCheckOpen(false)} /> : null}
      {stage}
      {status.state === 'done' || status.state === 'error' ? (
        <div className={`ds-toast ${status.state === 'error' ? 'error' : ''}`} role={status.state === 'error' ? 'alert' : 'status'} data-testid={`export-${status.state}`}>
          <span>
            {status.state === 'done'
              ? `${status.fileName} 저장 · ${status.result.width}×${status.result.height}px 확인됨${status.result.pages > 1 ? ` · ${status.result.pages}쪽` : ''} · ${(status.result.bytes / 1024).toFixed(0)}KB`
              : `출력 실패 — ${status.message}`}
          </span>
          <button className="ds-icon" onClick={dismiss} aria-label="닫기">
            <IconClose />
          </button>
        </div>
      ) : null}
    </div>
  );
}
