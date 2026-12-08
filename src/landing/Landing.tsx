'use client';
import { useEffect } from 'react';
import { Page } from './parts';
import { LiveStage } from './LiveStage';
import { CaptureDemo, CollectionStrip, LayoutDemo, Pricing, Showcase, UseCases } from './sections';

const FLOW = [
  { t: '시작점 고르기', d: '빈 캔버스나 업무별 템플릿에서 시작합니다.' },
  { t: '위젯 넣기', d: '숫자, 추이, 보고 표, 할 일, 일정까지 25종을 고릅니다.' },
  { t: '자동 배치', d: '몇 개를 넣든 빈 곳 없이 다시 배치됩니다. 끌어서 바꿔도 됩니다.' },
  { t: '내 데이터로', d: '표에 직접 적거나 엑셀·CSV를 가져와 위젯에 연결합니다.' },
  { t: '디자인 바꾸기', d: '위젯마다 그래프 모양과 컬렉션을 따로 고릅니다.' },
  { t: '저장하고 출력', d: '자동 저장되고, 원하는 비율의 PNG·JPG·PDF로 내보냅니다.' },
];

export function Landing() {
  // 편집기가 '/'에 있던 시절의 주소(#/p/…, #/studio, ?template=, ?add=)는 편집기로 보낸다 — 기존 링크·북마크 보존
  useEffect(() => {
    const { hash, search } = window.location;
    const q = new URLSearchParams(search);
    if (/^#\/(p\/|studio)/.test(hash) || q.has('template') || q.has('add')) window.location.replace(`/app${search}${hash}`);
  }, []);
  return (
    <Page current="/">
      <section className="ld-hero" aria-labelledby="hero-title">
        <h1 id="hero-title">
          <span>필요한 위젯을 고르면,</span> <span>당신의 대시보드가 완성됩니다.</span>
        </h1>
        <div className="ld-hero-text">
          <p className="ld-tag" lang="en">
            Your data. Your widgets. Your dashboard.
          </p>
          <p className="ld-lede">휴대폰 홈 화면에 위젯을 놓듯 숫자와 그래프를 골라 담으면, 보고서 한 장이 자리를 잡습니다. 데이터를 바꾸고 디자인을 고른 뒤 이미지로 내보내세요.</p>
          <div className="ld-cta">
            <a className="ld-btn primary large" href="/app" data-testid="hero-start">
              바로 만들기
            </a>
            <a className="ld-btn ghost large" href="/templates">
              템플릿 둘러보기
            </a>
          </div>
          <p className="ld-note">가입하지 않아도 됩니다. 올린 파일과 숫자는 서버로 보내지 않고 이 브라우저 안에서만 처리합니다.</p>
        </div>
        <LiveStage />
      </section>

      <section className="ld-sec" aria-labelledby="flow-title">
        <h2 id="flow-title">여섯 걸음이면 한 장이 나옵니다</h2>
        <ol className="ld-flow">
          {FLOW.map((f, i) => (
            <li key={f.t}>
              <span className="n" aria-hidden="true">
                {i + 1}
              </span>
              <b>{f.t}</b>
              <p>{f.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="ld-sec" aria-labelledby="show-title">
        <div className="ld-head">
          <h2 id="show-title">위젯은 장식이 아니라 읽히는 그래프입니다</h2>
          <p>직접 다듬은 96가지 그래프 디자인과 9가지 표면 재질. 모두 실제 데이터로 그린 화면이며, 누르면 그 디자인 그대로 편집기에 들어갑니다.</p>
        </div>
        <Showcase />
      </section>

      <section className="ld-sec" aria-labelledby="layout-title">
        <div className="ld-head">
          <h2 id="layout-title">배치는 알아서, 고치는 건 마음대로</h2>
          <p>같은 위젯 여덟 개에 레이아웃 틀만 바꿔 보세요. 편집기에서는 끌어서 자리를 바꾸고, 크기와 위치를 고정할 수도 있습니다.</p>
        </div>
        <LayoutDemo />
      </section>

      <section className="ld-sec" aria-labelledby="case-title">
        <div className="ld-head">
          <h2 id="case-title">업무마다 다른 구조로 시작하세요</h2>
          <p>재무 보고는 숫자와 예산 대비가 먼저, 프로젝트 점검은 진척과 위험이 먼저입니다. 템플릿을 고르면 내 프로젝트로 복사되어 바로 고칠 수 있습니다.</p>
        </div>
        <UseCases />
      </section>

      <section className="ld-sec" aria-labelledby="col-title">
        <div className="ld-head">
          <h2 id="col-title">디자인 컬렉션 일곱 가지</h2>
          <p>컬렉션은 숫자의 굵기, 제목 형식, 그래프 끝 모양, 표면 재질을 함께 바꿉니다. 한 대시보드 안에서 위젯마다 섞어 써도 됩니다.</p>
        </div>
        <CollectionStrip />
      </section>

      <section className="ld-sec" aria-labelledby="cap-title">
        <div className="ld-head">
          <h2 id="cap-title">비율을 고르면 다시 배치해서 내보냅니다</h2>
          <p>발표 화면, 보고서, 소셜 카드, 인쇄물. 편집한 배치는 그대로 두고 출력용 배치만 새로 만듭니다.</p>
        </div>
        <CaptureDemo />
      </section>

      <section className="ld-sec" aria-labelledby="price-title" id="pricing">
        <div className="ld-head">
          <h2 id="price-title">지금은 모두 무료로 씁니다</h2>
          <p>유료 요금제는 출시를 준비하고 있으며 아직 결제를 받지 않습니다. 아래 가격은 출시 전에 바뀔 수 있습니다.</p>
        </div>
        <Pricing />
      </section>

      <section className="ld-sec ld-trust" aria-labelledby="trust-title">
        <h2 id="trust-title">회사 숫자는 당신의 브라우저 밖으로 나가지 않습니다</h2>
        <ul>
          <li>
            <b>서버 업로드 없음</b>
            엑셀·CSV·이미지는 브라우저 안에서 읽고, 프로젝트는 이 기기의 저장소(IndexedDB)에 저장합니다.
          </li>
          <li>
            <b>외부 AI 전송 없음</b>
            데이터를 분석하려고 다른 서비스로 보내지 않습니다.
          </li>
          <li>
            <b>백업은 직접</b>
            브라우저 데이터를 지우면 프로젝트도 지워집니다. My Studio에서 백업 파일을 내려받아 두세요.
          </li>
        </ul>
        <a href="/privacy">데이터를 어떻게 처리하는지 자세히 보기</a>
      </section>

      <section className="ld-final" aria-labelledby="final-title">
        <h2 id="final-title">첫 위젯 하나면 충분합니다</h2>
        <a className="ld-btn primary large" href="/app" data-testid="final-start">
          바로 만들기
        </a>
      </section>
    </Page>
  );
}
