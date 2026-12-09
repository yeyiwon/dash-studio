'use client';
// 링크 공유 미리보기(1200×630) 원본. 실제 렌더러로 그린 재무 템플릿을 그대로 담는다.
// scratch/og.mjs가 이 화면을 찍어 app/opengraph-image.png로 저장한다.
import { useMemo } from 'react';
import { TEMPLATES } from '@/project-store/templates';
import { Mark, ScaledDashboard } from './parts';

export function OgCard() {
  const project = useMemo(() => TEMPLATES.find((t) => t.id === 'finance')!.make(), []);
  return (
    <div className="ld og-card" data-testid="og-card">
      <div className="og-text">
        <div className="og-logo">
          <Mark size={34} />
          <span>DASH STUDIO</span>
        </div>
        <h1>위젯을 골라<br />만드는 대시보드</h1>
        <p>숫자·그래프·표를 넣으면 자동으로 배치됩니다.<br />가입 없이 무료, 데이터는 브라우저 안에서만.</p>
      </div>
      <div className="og-shot">
        <ScaledDashboard project={project} label="재무 월간 보고 템플릿" />
      </div>
    </div>
  );
}
