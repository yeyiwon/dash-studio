'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { outputProject } from './outputStyle';
import { OpticsScale } from '@/design-system/MaterialLayer';
import { createPortal } from 'react-dom';
import type { Project } from '@/shared-types';
import { DashboardRenderer } from '@/dashboard-renderer/DashboardRenderer';
import { exportScale, resolvePages, resolveView, type RenderView } from '@/canvas';
import { ExportError, downloadBlob, renderImage, safeFileName, type PngResult } from './index';
import { buildPdf, type PdfPage } from './pdf';

export interface ExportResult extends PngResult {
  format: 'png' | 'jpeg' | 'pdf' | 'pptx';
  pages: number;
}
export type ExportStatus =
  | { state: 'idle' }
  | { state: 'working'; page?: number; total?: number }
  | { state: 'done'; result: ExportResult; fileName: string }
  | { state: 'error'; message: string; stage: string };

/**
 * 내보내기. 쪽마다 화면 밖 Export Stage에 원래 크기로 같은 DashboardRenderer(mode="export")를 그려 캡처한다.
 * PNG·JPG는 쪽마다 파일, PDF는 한 파일. 실제 파일을 디코딩해 해상도를 확인한 뒤에만 저장한다.
 */
export function usePngExport(project: Project) {
  const [status, setStatus] = useState<ExportStatus>({ state: 'idle' });
  const [stage, setStage] = useState<{ view: RenderView; page: { index: number; total: number } | null; scale: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const busy = useRef(false);
  const stageProject = useRef<Project | null>(null);
  const mounted = useRef<(() => void) | null>(null);

  // 스테이지가 그려지면 기다리던 쪽에 알린다
  useEffect(() => {
    if (stage && mounted.current) {
      const f = mounted.current;
      mounted.current = null;
      f();
    }
  }, [stage]);

  const mount = (s: NonNullable<typeof stage>) =>
    new Promise<HTMLElement>((resolve, reject) => {
      mounted.current = () => {
        const el = stageRef.current?.querySelector<HTMLElement>('[data-dashboard-root]');
        if (!el) return reject(new ExportError('Export Stage가 마운트되지 않았습니다.', 'render'));
        // 3D 오브젝트는 비동기로 그려진다: 모두 그려질 때까지(최대 10초) 기다린다
        const t0 = Date.now();
        const wait = () => {
          const pending = [...el.querySelectorAll<HTMLCanvasElement>('canvas[data-object3d]')].some((c) => c.dataset.rendered !== '1');
          if (!pending || Date.now() - t0 > 10000) resolve(el);
          else setTimeout(wait, 60);
        };
        wait();
      };
      setStage(s);
    });

  /** target: 'edit' = 편집 캔버스 그대로(PNG), 'capture' = Capture·Export Studio 설정(비율·해상도·형식·쪽) */
  const start = useCallback(async (opts: { download: boolean; target?: 'edit' | 'capture' } = { download: true }) => {
    if (busy.current) return;
    const target = opts.target ?? 'edit';
    // 캡처 출력은 출력 전용 스타일(있으면)로 그린다 — 원본 프로젝트는 바꾸지 않는다
    const p = target === 'capture' ? outputProject(projectRef.current) : projectRef.current;
    stageProject.current = p;
    const pages = target === 'edit' ? { views: [resolveView(p, 'edit')], overflow: resolveView(p, 'edit').layout.overflow, splitPossible: 0 } : resolvePages(p);
    if (pages.overflow.length) {
      setStatus({
        state: 'error',
        stage: 'layout',
        message: `출력 영역에 들어가지 않는 위젯이 ${pages.overflow.length}개 있어 내보내지 않았습니다. ${pages.splitPossible ? '쪽 나누기를 승인하거나 ' : ''}다른 비율을 고르세요.`,
      });
      return;
    }
    const format = target === 'edit' ? 'png' : (p.capture.format ?? 'png');
    // PPTX 이미지는 화면 2배 해상도로 (슬라이드 확대·인쇄에도 선명하게)
    const scale = target === 'edit' ? 1 : format === 'pptx' ? Math.max(2, exportScale(p.capture, pages.views[0].output)) : exportScale(p.capture, pages.views[0].output);
    const total = pages.views.length;
    busy.current = true;
    setStatus({ state: 'working', page: 1, total });
    try {
      const shots: PngResult[] = [];
      for (let i = 0; i < total; i++) {
        setStatus({ state: 'working', page: i + 1, total });
        const el = await mount({ view: pages.views[i], page: total > 1 ? { index: i + 1, total } : null, scale });
        shots.push(await renderImage(el, pages.views[i].output, { scale, format: format === 'png' || format === 'pptx' ? 'png' : 'jpeg', quality: format === 'pdf' ? 0.95 : 0.93 }));
      }
      const first = shots[0];
      let fileName: string;
      let blob: Blob;
      if (format === 'pptx') {
        const { buildPptx } = await import('./pptx');
        const built = await buildPptx(p, shots.map((s, i) => ({ view: pages.views[i], png: s.blob, width: s.width, height: s.height })), p.capture.pptxMode ?? 'image');
        blob = built.blob;
        fileName = safeFileName(p.name, first.width, first.height, new Date(), 'pptx');
        (window as unknown as { __lastPptx?: unknown }).__lastPptx = { imageWidgets: built.imageWidgets, mode: p.capture.pptxMode ?? 'image' };
        if (opts.download) downloadBlob(blob, fileName);
      } else if (format === 'pdf') {
        const pdfPages: PdfPage[] = await Promise.all(shots.map(async (s) => ({ jpeg: new Uint8Array(await s.blob.arrayBuffer()), width: s.width, height: s.height })));
        blob = buildPdf(pdfPages, { a4: p.capture.ratio === 'a4-landscape' || p.capture.ratio === 'a4-portrait', title: p.name });
        fileName = safeFileName(p.name, first.width, first.height, new Date(), 'pdf');
        if (opts.download) downloadBlob(blob, fileName);
      } else {
        const ext = format === 'png' ? 'png' : 'jpg';
        fileName = safeFileName(p.name, first.width, first.height, new Date(), ext, total > 1 ? 1 : undefined);
        blob = first.blob;
        if (opts.download) shots.forEach((s, i) => downloadBlob(s.blob, safeFileName(p.name, s.width, s.height, new Date(), ext, total > 1 ? i + 1 : undefined)));
      }
      const result: ExportResult = { ...first, blob, bytes: blob.size, format, pages: total, ms: shots.reduce((a, s) => a + s.ms, 0) };
      (window as unknown as { __lastExport?: unknown }).__lastExport = { width: first.width, height: first.height, bytes: blob.size, ms: result.ms, fileName, format, pages: total };
      setStatus({ state: 'done', result, fileName });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('ds:exported'));
    } catch (e) {
      const err = e instanceof ExportError ? e : new ExportError((e as Error).message, 'capture');
      console.error('[export]', err);
      setStatus({ state: 'error', message: err.message, stage: err.stage });
    } finally {
      busy.current = false;
      setStage(null);
    }
  }, []);

  const stageEl =
    stage && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={stageRef}
            aria-hidden
            data-export-stage=""
            style={{ position: 'fixed', left: -30000, top: 0, width: stage.view.output.width, height: stage.view.output.height, overflow: 'hidden', pointerEvents: 'none' }}
          >
            <OpticsScale.Provider value={Math.min(3, Math.max(1, stage.scale))}>
              <DashboardRenderer project={stageProject.current ?? projectRef.current} view={stage.view} mode="export" page={stage.page} />
            </OpticsScale.Provider>
          </div>,
          document.body,
        )
      : null;

  const dismiss = useCallback(() => setStatus({ state: 'idle' }), []);
  return { status, start, dismiss, stage: stageEl };
}
