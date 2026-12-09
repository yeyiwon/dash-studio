'use client';
import { useEffect } from 'react';
import { Page } from './parts';
import { LiveStage } from './LiveStage';
import { CaptureDemo, CollectionStrip, Faq, FreeScope, LayoutDemo, Showcase, UseCases } from './sections';

const FLOW = [
  { t: '시작 방법 고르기', d: '템플릿, 엑셀 데이터, 빈 화면 중 하나로 시작합니다. 가입은 필요 없습니다.' },
  { t: '위젯 넣기', d: '숫자, 추이, 목표 대비, 보고 표, 할 일까지 25종. 캔버스에서 위·아래·옆 자리를 고를 수 있습니다.' },
  { t: '자동 배치', d: '몇 개를 넣든 빈 곳 없이 다시 배치됩니다. 끌어서 바꾸고 크기와 위치를 고정해도 됩니다.' },
  { t: '내 데이터로', d: '엑셀·CSV를 가져오면 데이터에 맞는 그래프를 이유와 함께 제안합니다. 표를 고치면 위젯이 함께 바뀝니다.' },
  { t: '디자인 바꾸기', d: '위젯마다 그래프 모양, 컬렉션, 표면 재질을 따로 고릅니다.' },
  { t: '저장하고 출력', d: '자동 저장되고 PNG·JPG·PDF·PPTX로 내보냅니다. 지난달 보고서를 복제해 데이터만 바꿔도 됩니다.' },
];

/** 활용 사례 쇼케이스: 업무 1 + 개인 5 */
const SHOWCASE = ['finance', 'spending', 'life-year', 'game-log', 'creator', 'habits'];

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
          <span>위젯을 골라</span> <span>만드는 대시보드</span>
        </h1>
        <div className="ld-hero-text">
          <p className="ld-lede">KPI, 추이 그래프, 보고 표, 할 일 같은 위젯을 넣으면 화면에 맞게 자동으로 배치됩니다. 엑셀·CSV를 연결하고 PNG·PDF·PPTX로 내보낼 수 있습니다.</p>
          <div className="ld-cta">
            <a className="ld-btn primary large" href="/app?start" data-testid="hero-start">
              바로 만들기
            </a>
            <a className="ld-btn ghost large" href="/templates">
              템플릿 둘러보기
            </a>
          </div>
          <p className="ld-note">가입 없이 무료로, 브라우저에서 바로 씁니다. 파일과 데이터는 서버로 보내지 않습니다.</p>
          <p className="ld-note ld-only-narrow">편집은 PC·태블릿 화면에 맞춰져 있습니다. 휴대폰에서는 템플릿 미리보기와 이미지 저장까지 됩니다.</p>
        </div>
        <LiveStage />
      </section>

      <section className="ld-sec" aria-labelledby="flow-title">
        <h2 id="flow-title">만드는 순서</h2>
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
        <figure className="ld-shot">
          <img src="/screens/editor.jpg" width={1600} height={960} loading="lazy" decoding="async" alt="DASH STUDIO 편집기 화면: 왼쪽 위젯 갤러리, 가운데 재무 보고 대시보드, 오른쪽 위젯 속성" />
          <figcaption>실제 편집기 화면입니다. 왼쪽에서 위젯을 고르고, 가운데에서 배치하고, 오른쪽에서 데이터와 디자인을 고칩니다.</figcaption>
        </figure>
      </section>

      <section className="ld-sec" aria-labelledby="show-title">
        <div className="ld-head">
          <h2 id="show-title">그래프 디자인</h2>
          <p>그래프 디자인 96가지와 표면 재질 8가지(평면·무광·종이·유리·진주)가 있습니다. 숫자 카드에 아이콘·증감·작은 그래프를 함께 넣는 복합 위젯도 있습니다. 아래는 실제 데이터로 그린 화면이고, 누르면 같은 디자인으로 편집기가 열립니다.</p>
        </div>
        <Showcase />
      </section>

      <section className="ld-sec" aria-labelledby="layout-title">
        <div className="ld-head">
          <h2 id="layout-title">자동 배치와 레이아웃 틀</h2>
          <p>같은 위젯 8개에 레이아웃 틀만 바꾼 결과입니다. 편집기에서는 넣을 자리를 캔버스에서 고르고, 끌어서 자리를 바꾸고, 크기와 위치를 고정할 수 있습니다. 자리가 모자라면 위젯을 숨기지 않고 알려 줍니다.</p>
        </div>
        <LayoutDemo />
      </section>

      <section className="ld-sec" aria-labelledby="case-title">
        <div className="ld-head">
          <h2 id="case-title">이렇게 쓸 수 있어요</h2>
          <p>회사 보고서부터 가계부, 연말 회고, 게임 기록, 채널 성과, 습관 기록까지 같은 위젯으로 만든 결과물입니다. 숫자는 모두 가상 예시이고, 누르면 내 프로젝트로 복사되어 편집기에서 열립니다.</p>
        </div>
        <UseCases ids={SHOWCASE} />
        <p className="ld-more">
          <a href="/templates">템플릿 전체 보기</a>
        </p>
      </section>

      <section className="ld-sec" aria-labelledby="col-title">
        <div className="ld-head">
          <h2 id="col-title">디자인 컬렉션 7종</h2>
          <p>컬렉션은 숫자의 굵기, 제목 형식, 그래프 끝 모양, 표면 재질을 함께 바꿉니다. 한 대시보드 안에서 위젯마다 섞어 써도 됩니다.</p>
        </div>
        <CollectionStrip />
      </section>

      <section className="ld-sec" aria-labelledby="cap-title">
        <div className="ld-head">
          <h2 id="cap-title">출력 비율별 배치</h2>
          <p>발표 화면, 보고서, 소셜 카드, 인쇄물. 편집한 배치는 그대로 두고 출력용 배치만 새로 만듭니다. PowerPoint로 내보내면 제목·숫자·표·기본 차트는 편집할 수 있는 요소로 들어갑니다.</p>
        </div>
        <CaptureDemo />
      </section>

      <section className="ld-sec" aria-labelledby="price-title" id="pricing">
        <div className="ld-head">
          <h2 id="price-title">무료 이용</h2>
          <p>가입도 결제도 없이 모든 기능을 씁니다. 지금은 베타 서비스입니다.</p>
        </div>
        <FreeScope />
      </section>

      <section className="ld-sec ld-trust" aria-labelledby="trust-title">
        <h2 id="trust-title">데이터 처리 방식</h2>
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
            브라우저 데이터를 지우면 프로젝트도 지워집니다. 내 프로젝트에서 백업 파일을 내려받아 두세요.
          </li>
        </ul>
        <a href="/privacy">데이터를 어떻게 처리하는지 자세히 보기</a>
      </section>

      <section className="ld-sec" aria-labelledby="faq-title">
        <h2 id="faq-title">자주 묻는 질문</h2>
        <Faq />
      </section>

      <section className="ld-final" aria-labelledby="final-title">
        <div>
          <h2 id="final-title">가입 없이 바로 시작할 수 있습니다</h2>
          <p className="ld-final-ways">템플릿, 엑셀 데이터, 빈 화면 중에서 골라 시작합니다.</p>
        </div>
        <a className="ld-btn primary large" href="/app?start" data-testid="final-start">
          바로 만들기
        </a>
      </section>
    </Page>
  );
}
