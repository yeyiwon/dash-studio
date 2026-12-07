'use client';
import { useMemo, useRef } from 'react';
import { useProjectStore } from '@/project-store/store';
import { DashboardRenderer } from '@/dashboard-renderer/DashboardRenderer';
import { CAPTURE_RATIOS, CUSTOM_LIMITS, resolveView } from '@/canvas';
import { useFitScale } from './CanvasView';
import { IconArrowLeft, IconDownload } from './icons';

/**
 * 편집 UI 없이 결과물만 보여준다. 하단 바는 결과물 바깥에 있고 PNG에 포함되지 않는다(출력은 별도 Export Stage).
 * 출력 비율을 바꾸면 그 비율에 맞춰 자동으로 다시 배치한다. 편집 화면의 배치는 그대로 보존된다.
 */
export function CaptureMode({ onExport, exporting }: { onExport: () => void; exporting: boolean }) {
  const project = useProjectStore((s) => s.project);
  const setCapture = useProjectStore((s) => s.setCapture);
  const view = useMemo(() => resolveView(project, 'capture'), [project]);
  const ref = useRef<HTMLDivElement>(null);
  const { width: W, height: H } = view.output;
  const scale = useFitScale(ref, W, H, 32);
  const overflow = view.layout.overflow;
  const ratio = project.capture.ratio;

  return (
    <div className="ds-capture" role="dialog" aria-label="캡처 모드" data-testid="capture-mode">
      <div className="frame" ref={ref}>
        <div className="ds-sheet" style={{ width: W * scale, height: H * scale }} data-testid="capture-sheet" data-output={`${W}x${H}`}>
          <div className="ds-sheet-scale" style={{ width: W, height: H, transform: `scale(${scale})` }}>
            <DashboardRenderer project={project} view={view} mode="capture" />
          </div>
        </div>
      </div>
      <div className="bar">
        <button className="ds-btn" onClick={() => useProjectStore.getState().setCaptureMode(false)} data-testid="exit-capture">
          <IconArrowLeft /> 편집으로 돌아가기 <span style={{ color: 'var(--ink-3)', fontWeight: 400 }}>Esc</span>
        </button>
        <div className="ratios" role="radiogroup" aria-label="출력 비율">
          {CAPTURE_RATIOS.map((r) => (
            <button
              key={r.id}
              role="radio"
              aria-checked={ratio === r.id}
              className={ratio === r.id ? 'on' : undefined}
              onClick={() => setCapture({ ratio: r.id })}
              data-testid={`ratio-${r.id}`}
            >
              {r.label}
            </button>
          ))}
          {ratio === 'custom' ? (
            <span className="custom">
              {(['width', 'height'] as const).map((k) => (
                <input
                  key={k}
                  type="number"
                  min={CUSTOM_LIMITS.min}
                  max={CUSTOM_LIMITS.max}
                  step={10}
                  aria-label={k === 'width' ? '가로(px)' : '세로(px)'}
                  defaultValue={project.capture.custom[k]}
                  onBlur={(e) => setCapture({ custom: { ...project.capture.custom, [k]: Number(e.target.value) } })}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  data-testid={`custom-${k}`}
                />
              ))}
            </span>
          ) : null}
        </div>
        <span className="spec" data-testid="capture-spec">
          {W} × {H} px · PNG{view.layout.usedFallback ? ' · 압축 밀도' : ''}
          {overflow.length ? <b style={{ color: 'var(--danger)' }}> · {overflow.length}개 위젯이 이 비율에 들어가지 않음</b> : null}
        </span>
        <button className="ds-btn primary" onClick={onExport} disabled={exporting || overflow.length > 0} data-testid="capture-download">
          <IconDownload /> {exporting ? '출력 중…' : 'PNG 다운로드'}
        </button>
      </div>
    </div>
  );
}
