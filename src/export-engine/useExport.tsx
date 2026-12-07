'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Project } from '@/shared-types';
import { DashboardRenderer } from '@/dashboard-renderer/DashboardRenderer';
import { resolveView, type RenderView } from '@/canvas';
import { ExportError, downloadBlob, renderPng, safeFileName, type PngResult } from './index';

export type ExportStatus =
  | { state: 'idle' }
  | { state: 'working' }
  | { state: 'done'; result: PngResult; fileName: string }
  | { state: 'error'; message: string; stage: string };

/**
 * PNG 내보내기. 요청 시 화면 밖에 1920×1080 Export Stage를 마운트하고,
 * 같은 DashboardRenderer(mode="export")를 캡처한 뒤 해상도를 검증하고 다운로드한다.
 */
export function usePngExport(project: Project) {
  const [status, setStatus] = useState<ExportStatus>({ state: 'idle' });
  const [stageOn, setStageOn] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const pending = useRef<{ download: boolean } | null>(null);
  const viewRef = useRef<RenderView | null>(null);

  /** target: 'edit' = 편집 캔버스 그대로, 'capture' = Capture Mode에서 고른 출력 비율 */
  const start = useCallback((opts: { download: boolean; target?: 'edit' | 'capture' } = { download: true }) => {
    if (pending.current) return;
    const view = resolveView(projectRef.current, opts.target ?? 'edit');
    if (view.layout.overflow.length) {
      setStatus({
        state: 'error',
        stage: 'layout',
        message: `출력 영역에 들어가지 않는 위젯이 ${view.layout.overflow.length}개 있어 내보내지 않았습니다. 위젯을 삭제하거나 밀집 배치·다른 비율을 사용하세요.`,
      });
      return;
    }
    viewRef.current = view;
    pending.current = opts;
    setStatus({ state: 'working' });
    setStageOn(true);
  }, []);

  useEffect(() => {
    if (!stageOn || !pending.current) return;
    const opts = pending.current;
    const el = stageRef.current?.querySelector<HTMLElement>('[data-dashboard-root]');
    const view = viewRef.current!;
    (async () => {
      try {
        if (!el) throw new ExportError('Export Stage가 마운트되지 않았습니다.', 'render');
        const result = await renderPng(el, view.output);
        const fileName = safeFileName(projectRef.current.name, result.width, result.height);
        if (opts.download) downloadBlob(result.blob, fileName);
        (window as unknown as { __lastExport?: unknown }).__lastExport = { width: result.width, height: result.height, bytes: result.bytes, ms: result.ms, fileName };
        setStatus({ state: 'done', result, fileName });
      } catch (e) {
        const err = e instanceof ExportError ? e : new ExportError((e as Error).message, 'capture');
        console.error('[export]', err);
        setStatus({ state: 'error', message: err.message, stage: err.stage });
      } finally {
        pending.current = null;
        setStageOn(false);
      }
    })();
  }, [stageOn]);

  const stage =
    stageOn && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={stageRef}
            aria-hidden
            data-export-stage=""
            style={{ position: 'fixed', left: -30000, top: 0, width: viewRef.current!.output.width, height: viewRef.current!.output.height, overflow: 'hidden', pointerEvents: 'none' }}
          >
            <DashboardRenderer project={projectRef.current} view={viewRef.current!} mode="export" />
          </div>,
          document.body,
        )
      : null;

  const dismiss = useCallback(() => setStatus({ state: 'idle' }), []);
  return { status, start, dismiss, stage };
}
