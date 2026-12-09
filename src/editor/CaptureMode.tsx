'use client';
import { useMemo, useRef } from 'react';
import { useProjectStore } from '@/project-store/store';
import { DashboardRenderer } from '@/dashboard-renderer/DashboardRenderer';
import { CAPTURE_RATIOS, CUSTOM_LIMITS, RESOLUTIONS, exportScale, resolvePages } from '@/canvas';
import { useFitScale } from './CanvasView';
import { IconChevronLeft, IconDownload } from './icons';
import { outputProject } from '@/export-engine/outputStyle';
import { PPTX_EDITABLE_NOTE } from '@/export-engine/pptx';
import { ACCENTS } from '@/design-system';
import { pearlReport } from '@/theme-engine';

/** 용도로 고르기 — 비율·형식을 몰라도 한 번에 */
const USES = [
  { id: 'present', label: '발표 자료', hint: '16:9 · PowerPoint', set: { ratio: '16:9', format: 'pptx' } },
  { id: 'report', label: '보고서 제출·인쇄', hint: 'A4 가로 · PDF', set: { ratio: 'a4-landscape', format: 'pdf' } },
  { id: 'share', label: '메신저·메일 공유', hint: '16:9 · PNG 이미지', set: { ratio: '16:9', format: 'png' } },
] as const;

const FORMATS = [
  { id: 'png', label: 'PNG', hint: '화면·발표용 무손실' },
  { id: 'jpeg', label: 'JPG', hint: '가벼운 공유용' },
  { id: 'pdf', label: 'PDF', hint: '보고서 제출·인쇄' },
  { id: 'pptx', label: 'PPTX', hint: 'PowerPoint 슬라이드' },
] as const;

/**
 * Capture & Export Studio — 편집 UI 없이 결과물만 보여주고 비율·해상도·형식을 고른다.
 * 출력 비율을 바꾸면 출력용 배치를 따로 만든다(편집 배치는 그대로). 들어가지 않으면 잘라내지 않고,
 * 다른 비율이나 쪽 나누기를 제안한다 — 쪽 나누기는 사용자가 누를 때만 적용된다.
 */
export function CaptureMode({ onExport, exporting }: { onExport: () => void; exporting: boolean }) {
  const original = useProjectStore((s) => s.project);
  // 출력 전용 스타일 미리보기: 원본은 그대로, 여기서만 바뀐 모습으로 보여 준다
  const project = useMemo(() => outputProject(original), [original]);
  const setCapture = useProjectStore((s) => s.setCapture);
  const pages = useMemo(() => resolvePages(project), [project]);
  const view = pages.views[0];
  const ref = useRef<HTMLDivElement>(null);
  const { width: W, height: H } = view.output;
  const n = pages.views.length;
  const scale = useFitScale(ref, n > 1 ? W * Math.min(n, 2) + 24 : W, H, 32);
  const overflow = pages.overflow;
  const c = project.capture;
  const ratio = c.ratio;
  const format = c.format ?? 'png';
  const k = exportScale(c, view.output);
  const px = `${Math.round(W * k)} × ${Math.round(H * k)}`;

  return (
    <div className="ds-capture" role="dialog" aria-label="다운로드" data-testid="capture-mode">
      <div className="frame" ref={ref}>
        <div className={`pages${n > 1 ? ' multi' : ''}`}>
          {pages.views.map((v, i) => (
            <figure key={i} className="page">
              <div className="ds-sheet" style={{ width: W * scale, height: H * scale }} data-testid={i === 0 ? 'capture-sheet' : `capture-sheet-${i + 1}`} data-output={`${W}x${H}`}>
                <div className="ds-sheet-scale" style={{ width: W, height: H, transform: `scale(${scale})` }}>
                  <DashboardRenderer project={project} view={v} mode="capture" page={n > 1 ? { index: i + 1, total: n } : null} />
                </div>
              </div>
              {n > 1 ? (
                <figcaption>
                  {i + 1} / {n}쪽
                </figcaption>
              ) : null}
            </figure>
          ))}
        </div>
      </div>
      <div className="bar">
        <button className="ds-back" onClick={() => useProjectStore.getState().setCaptureMode(false)} data-testid="exit-capture" title="편집으로 돌아가기 (Esc)">
          <IconChevronLeft /> <span>편집</span>
        </button>
        <div className="groups">
        <div className="opt">
          <span>어디에 쓰나요?</span>
          <div className="ratios" role="group" aria-label="용도로 고르기">
            {USES.map((u) => {
              const on = ratio === u.set.ratio && format === u.set.format;
              return (
                <button key={u.id} aria-pressed={on} className={on ? 'on' : undefined} title={u.hint} onClick={() => setCapture({ ratio: u.set.ratio, format: u.set.format, split: false })} data-testid={`use-${u.id}`}>
                  {u.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="opt">
          <span>출력 비율</span>
          <div className="ratios" role="radiogroup" aria-label="출력 비율">
            {CAPTURE_RATIOS.map((r) => (
              <button key={r.id} role="radio" aria-checked={ratio === r.id} className={ratio === r.id ? 'on' : undefined} onClick={() => setCapture({ ratio: r.id, split: false })} data-testid={`ratio-${r.id}`}>
                {r.id === 'canvas' ? '편집 화면' : r.label}
              </button>
            ))}
            {ratio === 'custom' ? (
              <span className="custom">
                {(['width', 'height'] as const).map((key) => (
                  <input
                    key={key}
                    type="number"
                    min={CUSTOM_LIMITS.min}
                    max={CUSTOM_LIMITS.max}
                    step={10}
                    aria-label={key === 'width' ? '가로(px)' : '세로(px)'}
                    defaultValue={c.custom[key]}
                    onBlur={(e) => setCapture({ custom: { ...c.custom, [key]: Number(e.target.value) } })}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                    data-testid={`custom-${key}`}
                  />
                ))}
              </span>
            ) : null}
          </div>
        </div>
        <div className="opt">
          <span>해상도</span>
          <div className="ratios" role="radiogroup" aria-label="출력 해상도">
            {RESOLUTIONS.map((r) => (
              <button key={r.id} role="radio" title={r.hint} aria-checked={(c.resolution ?? 'base') === r.id} className={(c.resolution ?? 'base') === r.id ? 'on' : undefined} onClick={() => setCapture({ resolution: r.id })} data-testid={`res-${r.id}`}>
                {r.label}
              </button>
            ))}
            {c.resolution === 'custom' ? (
              <span className="custom">
                <input
                  type="number"
                  min={800}
                  max={8000}
                  step={10}
                  aria-label="긴 변(px)"
                  defaultValue={c.customLong ?? 3840}
                  onBlur={(e) => setCapture({ customLong: Math.min(8000, Math.max(800, Number(e.target.value) || 3840)) })}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  data-testid="res-custom-long"
                />
              </span>
            ) : null}
          </div>
        </div>
        <div className="opt">
          <span>파일 형식</span>
          <div className="ratios" role="radiogroup" aria-label="파일 형식">
            {FORMATS.map((f) => (
              <button key={f.id} role="radio" title={f.hint} aria-checked={format === f.id} className={format === f.id ? 'on' : undefined} onClick={() => setCapture({ format: f.id })} data-testid={`fmt-${f.id}`}>
                {f.label}
              </button>
            ))}
          </div>
        </div>
          {format === 'pptx' ? (
            <div className="opt">
              <span>PowerPoint</span>
              <div className="ratios" role="radiogroup" aria-label="PowerPoint 방식">
                <button role="radio" aria-checked={(c.pptxMode ?? 'image') === 'image'} className={(c.pptxMode ?? 'image') === 'image' ? 'on' : undefined} onClick={() => setCapture({ pptxMode: 'image' })} title="화면과 똑같은 고해상도 이미지 슬라이드 (편집 불가)" data-testid="pptx-image">
                  이미지(화면 그대로)
                </button>
                <button role="radio" aria-checked={c.pptxMode === 'editable'} className={c.pptxMode === 'editable' ? 'on' : undefined} onClick={() => setCapture({ pptxMode: 'editable' })} title={PPTX_EDITABLE_NOTE} data-testid="pptx-editable">
                  편집 가능(실험)
                </button>
              </div>
            </div>
          ) : null}
          <div className="opt">
            <span>출력 스타일</span>
            <div className="ratios" role="radiogroup" aria-label="출력 스타일">
              <button role="radio" aria-checked={(c.outputStyle ?? 'original') === 'original'} className={(c.outputStyle ?? 'original') === 'original' ? 'on' : undefined} onClick={() => setCapture({ outputStyle: 'original' })} data-testid="out-original">
                원본 디자인
              </button>
              <button role="radio" aria-checked={c.outputStyle === 'presentation'} className={c.outputStyle === 'presentation' ? 'on' : undefined} onClick={() => setCapture({ outputStyle: 'presentation' })} title="흰 바탕·평면·발표용 글자 크기. 원본 프로젝트는 바뀌지 않습니다" data-testid="out-presentation">
                회사 제출용
              </button>
            </div>
            {c.outputStyle === 'presentation' ? (
              <div className="brand" role="radiogroup" aria-label="브랜드 색">
                {ACCENTS.map((a) => (
                  <button key={a.key} role="radio" aria-checked={c.brandColor === a.key} aria-label={`브랜드 색 ${a.label}`} title={a.label} style={{ background: pearlReport.palette[a.key].solid }} onClick={() => setCapture({ brandColor: c.brandColor === a.key ? undefined : a.key })} data-testid={`brand-${a.key}`} />
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <div className="act">
        <span className="spec" data-testid="capture-spec">
          {format === 'pptx' ? `PPTX · ${(c.pptxMode ?? 'image') === 'image' ? '이미지 슬라이드' : '편집 가능 슬라이드'}` : `${px} px · ${format === 'jpeg' ? 'JPG' : format.toUpperCase()}`}
          {c.outputStyle === 'presentation' ? ' · 회사 제출용 스타일(원본 유지)' : ''}
          {n > 1 ? ` · ${n}쪽` : ''}
          {view.layout.usedFallback ? ' · 압축 밀도' : ''}
        </span>
        {overflow.length ? (
          <span className="warn" role="alert" data-testid="capture-overflow">
            {overflow.length}개 위젯이 이 비율에 들어가지 않습니다 — 다른 비율을 고르거나
            {pages.splitPossible ? (
              <button onClick={() => setCapture({ split: true })} data-testid="capture-split">
                {pages.splitPossible}쪽으로 나누기
              </button>
            ) : (
              ' 위젯을 줄이세요'
            )}
          </span>
        ) : c.split && n > 1 ? (
          <button className="ds-btn ghost" onClick={() => setCapture({ split: false })} data-testid="capture-unsplit">
            쪽 나누기 해제
          </button>
        ) : null}
        <button className="ds-btn primary" onClick={onExport} disabled={exporting || overflow.length > 0} data-testid="capture-download">
          <IconDownload /> {exporting ? '출력 중…' : `${format === 'jpeg' ? 'JPG' : format.toUpperCase()} 다운로드`}
        </button>
        </div>
      </div>
    </div>
  );
}
