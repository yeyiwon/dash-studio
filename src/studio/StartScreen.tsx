'use client';
// 처음 온 사람의 시작 화면 — 세 가지 시작 방법(템플릿 · 엑셀 데이터 · 직접 만들기)을 실제 미리보기와 함께 고른다.
// 프로젝트가 이미 있는 사람에게는 나오지 않는다(?start 링크로만). 팝업이 아니라 한 화면, 고르면 바로 편집기로 간다.
import { useMemo, useState } from 'react';
import type { Project } from '@/shared-types';
import { TEMPLATES, build, corporateDemo } from '@/project-store/templates';
import { useProjectStore } from '@/project-store/store';
import { uid } from '@/persistence';
import { useWorkspace } from '@/persistence/workspace';
import { ScaledDashboard } from '@/landing/parts';
import { Mark } from '@/landing/parts';
import './start.css';

const EOK = 100_000_000;
/** '엑셀로 시작' 미리보기: 아래 표 그대로의 숫자로 그린 위젯 */
const SAMPLE = [
  ['7월', 12.4, 12.2],
  ['8월', 12.1, 12.5],
  ['9월', 12.9, 12.7],
  ['10월', 13.3, 13.0],
  ['11월', 13.8, 13.5],
] as const;

function dataPreview(): Project {
  const last = SAMPLE[SAMPLE.length - 1];
  return build(
    'start-data',
    '월별 매출',
    { title: '월별 매출', period: '', subtitle: '', showDemoBadge: false },
    [
      { type: 'kpi', variant: 'large', title: '매출', importance: 3, data: { kind: 'currency', value: last[1] * EOK, previous: SAMPLE[SAMPLE.length - 2][1] * EOK } },
      { type: 'line', variant: 'smooth', title: '매출 추이', data: { kind: 'currency', series: SAMPLE.map(([m, v]) => ({ label: m, value: v * EOK })) } },
      { type: 'progress', variant: 'track', title: '목표 대비', data: { current: Math.round((last[1] / last[2]) * 1000) / 10, target: 100, unitLabel: '%' } },
    ],
  );
}

const CORE = TEMPLATES.filter((t) => !t.group && t.id !== 'blank');

export function StartScreen() {
  const [step, setStep] = useState<'choose' | 'templates'>('choose');
  const finance = useMemo(() => TEMPLATES.find((t) => t.id === 'finance')!.make(), []);
  const data = useMemo(dataPreview, []);
  const ws = useWorkspace.getState();
  const blank = () => ({ ...TEMPLATES.find((t) => t.id === 'blank')!.make(), id: uid('p') });

  const startData = async () => {
    await ws.create(blank());
    useProjectStore.getState().openDataStudio();
  };
  const startBlank = async () => {
    await ws.create(blank());
    useProjectStore.getState().setAddOpen(true);
  };

  if (step === 'templates')
    return (
      <main className="st" data-testid="start-templates">
        <header className="st-head">
          <button className="st-back" onClick={() => setStep('choose')} data-testid="start-back">
            ← 시작 방법 다시 고르기
          </button>
          <h1>어떤 보고서를 만드나요?</h1>
          <p>템플릿을 고르면 예시 숫자가 들어 있는 대시보드가 열립니다. 숫자와 제목은 바로 고칠 수 있습니다.</p>
        </header>
        <ul className="st-tpls">
          {CORE.map((t) => (
            <li key={t.id}>
              <button onClick={() => void ws.create({ ...t.make(), id: uid('p') })} data-testid={`start-tpl-${t.id}`}>
                <TplPreview id={t.id} label={t.label} />
                <b>{t.label}</b>
                <span>{t.description}</span>
              </button>
            </li>
          ))}
        </ul>
      </main>
    );

  return (
    <main className="st" data-testid="start-screen">
      <header className="st-head">
        <span className="st-brand">
          <Mark size={20} /> DASH STUDIO
        </span>
        <h1>어떻게 시작할까요?</h1>
        <p>가입 없이 이 브라우저에서 바로 만듭니다. 만든 화면은 자동으로 저장되고 PNG·PDF·PPT로 내려받을 수 있습니다.</p>
      </header>
      <div className="st-ways">
        <button className="st-way" onClick={() => setStep('templates')} data-testid="start-template">
          <div className="st-pic">
            <ScaledDashboard project={finance} label="재무 보고 템플릿 미리보기" />
          </div>
          <b>템플릿으로 시작</b>
          <span>재무·영업·프로젝트 보고서 틀에서 시작해 숫자만 바꿉니다. 가장 빠릅니다.</span>
        </button>
        <button className="st-way" onClick={() => void startData()} data-testid="start-data">
          <div className="st-pic st-data">
            <table aria-hidden="true">
              <thead>
                <tr>
                  <th>월</th>
                  <th>매출(억)</th>
                  <th>목표(억)</th>
                </tr>
              </thead>
              <tbody>
                {SAMPLE.map(([m, v, t]) => (
                  <tr key={m}>
                    <td>{m}</td>
                    <td>{v}</td>
                    <td>{t}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <i aria-hidden="true">→</i>
            <div className="st-data-out">
              <ScaledDashboard project={data} label="표에서 만든 위젯 미리보기" />
            </div>
          </div>
          <b>엑셀 데이터로 시작</b>
          <span>엑셀·CSV 파일을 올리거나 표를 붙여 넣으면 맞는 그래프를 골라 드립니다.</span>
        </button>
        <button className="st-way" onClick={() => void startBlank()} data-testid="start-blank">
          <div className="st-pic st-blank" aria-hidden="true">
            <div>
              <em>+</em>
              <small>핵심 숫자 · 추이 · 막대 · 구성 · 할 일</small>
            </div>
          </div>
          <b>직접 만들기</b>
          <span>빈 화면에 필요한 위젯을 하나씩 넣습니다. 넣을 위치도 고를 수 있습니다.</span>
        </button>
      </div>
      <footer className="st-foot">
        <button onClick={() => void ws.create({ ...corporateDemo(), id: uid('p') })} data-testid="start-demo">
          예시 대시보드부터 둘러보기
        </button>
        <button onClick={() => ws.goStudio()} data-testid="start-projects">
          내 프로젝트
        </button>
        <a href="/">서비스 소개</a>
      </footer>
    </main>
  );
}

function TplPreview({ id, label }: { id: string; label: string }) {
  const p = useMemo(() => TEMPLATES.find((t) => t.id === id)!.make(), [id]);
  return (
    <div className="st-pic">
      <ScaledDashboard project={p} label={`${label} 미리보기`} />
    </div>
  );
}
