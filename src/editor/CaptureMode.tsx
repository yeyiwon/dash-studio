'use client';
import { useRef } from 'react';
import { useProjectStore } from '@/project-store/store';
import { DashboardRenderer } from '@/dashboard-renderer/DashboardRenderer';
import { getTheme } from '@/theme-engine';
import { useFitScale } from './CanvasView';
import { IconArrowLeft, IconDownload } from './icons';

/** 편집 UI 없이 결과물만 보여준다. 하단 바는 결과물 바깥에 있고 PNG에 포함되지 않는다(출력은 별도 Export Stage). */
export function CaptureMode({ onExport, exporting }: { onExport: () => void; exporting: boolean }) {
  const project = useProjectStore((s) => s.project);
  const theme = getTheme(project.dashboard.themeId);
  const ref = useRef<HTMLDivElement>(null);
  const scale = useFitScale(ref, theme.canvas.width, theme.canvas.height, 32);
  return (
    <div className="ds-capture" role="dialog" aria-label="캡처 모드" data-testid="capture-mode">
      <div className="frame" ref={ref}>
        <div className="ds-sheet" style={{ width: theme.canvas.width * scale, height: theme.canvas.height * scale }} data-testid="capture-sheet">
          <div className="ds-sheet-scale" style={{ width: theme.canvas.width, height: theme.canvas.height, transform: `scale(${scale})` }}>
            <DashboardRenderer project={project} mode="capture" />
          </div>
        </div>
      </div>
      <div className="bar">
        <button className="ds-btn" onClick={() => useProjectStore.getState().setCaptureMode(false)} data-testid="exit-capture">
          <IconArrowLeft /> 편집으로 돌아가기 <span style={{ color: 'var(--ink-3)', fontWeight: 400 }}>Esc</span>
        </button>
        <span className="spec">16:9 · 1920 × 1080 px · PNG · 미리보기 {Math.round(scale * 100)}%</span>
        <button className="ds-btn primary" onClick={onExport} disabled={exporting || project.layout.overflow.length > 0} data-testid="capture-download">
          <IconDownload /> {exporting ? '출력 중…' : 'PNG 다운로드'}
        </button>
      </div>
    </div>
  );
}
