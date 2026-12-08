// 출력 전용 스타일 — 원본 프로젝트를 바꾸지 않고, 캡처·내보내기에서만 Corporate Presentation으로 그린다.
import type { Project, WidgetInstance } from '@/shared-types';
import { DEFAULT_STYLE } from '@/theme-engine';

/** 회사 제출용: 흰 바탕, 평면, 그림자·광학 효과 없음, 발표용 밀도, 브랜드 강조색 하나 */
export function outputProject(p: Project): Project {
  if (p.capture.outputStyle !== 'presentation') return p;
  const brand = p.capture.brandColor;
  return {
    ...p,
    dashboard: { ...p.dashboard, style: { ...DEFAULT_STYLE, background: 'white', material: 'flat', density: 'presentation', gap: 22, canvas: p.dashboard.style?.canvas } },
    // 그래프 디자인(variant)·데이터·배치는 그대로, 표면·컬렉션만 기업 보고서 기준으로
    widgets: p.widgets.map((w) => ({ ...w, style: { ...w.style, design: 'auto', material: 'auto', mat: undefined, ...(brand ? { color: brand } : {}) } }) as WidgetInstance),
  };
}
