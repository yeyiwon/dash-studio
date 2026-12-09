'use client';
import { COLLECTIONS } from '@/design-system';
import { PREVIEW_BG } from '@/editor/WidgetLibrary';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import { MiniWidget, Page } from './parts';
import { Faq, FreeScope, UseCases } from './sections';

export function TemplatesPage() {
  return (
    <Page current="/templates">
      <div className="ld-pagehead">
        <h1>템플릿에서 시작하기</h1>
        <p>템플릿을 고르면 내 프로젝트로 새로 복사되어 편집기에서 열립니다. 원본은 바뀌지 않고, 위젯·데이터·디자인을 모두 고칠 수 있습니다. 숫자는 예시 데이터입니다.</p>
      </div>
      <section className="ld-sec" aria-label="템플릿 목록">
        <UseCases />
      </section>
      <section className="ld-sec" aria-labelledby="life-title">
        <div className="ld-head">
          <h2 id="life-title">활용 사례</h2>
          <p>업무 보고에 쓰는 위젯 그대로 가계부, 연말 회고, 게임 기록, 채널 성과, 습관 기록을 만들 수 있습니다. 숫자는 모두 가상 예시입니다.</p>
        </div>
        <UseCases group="활용 사례" />
      </section>
      <section className="ld-sec" aria-labelledby="biz-title">
        <div className="ld-head">
          <h2 id="biz-title">업무 보고 프리셋</h2>
          <p>회사에서 PowerPoint로 만들던 월간 보고를 위젯으로 구성했습니다. 재무 전용 기능이 아니라 같은 범용 위젯이라 지우고 더하고 디자인을 바꿀 수 있고, PPTX로 내보낼 수 있습니다.</p>
        </div>
        <UseCases group="업무 보고" />
      </section>
    </Page>
  );
}

export function CollectionsPage() {
  return (
    <Page current="/collections">
      <div className="ld-pagehead">
        <h1>디자인 컬렉션</h1>
        <p>지금 쓸 수 있는 컬렉션 일곱 가지입니다. 표면 재질(평면부터 유리까지)은 컬렉션과 따로 고릅니다. 위젯을 누르면 그 디자인 그대로 새 대시보드에 담겨 편집기가 열립니다. 편집기에서는 위젯마다 다른 컬렉션을 섞을 수 있습니다.</p>
      </div>
      <div className="ld-sec" style={{ paddingTop: 0 }}>
        {COLLECTIONS.map((c) => {
          const dark = c.id === 'orbital';
          return (
            <section key={c.id} id={c.id} className="ld-colsec" aria-labelledby={`c-${c.id}`} data-testid={`collection-${c.id}`}>
              <div className="ld-colsec-head">
                <h2 id={`c-${c.id}`}>{c.label}</h2>
                <span>{c.description}</span>
                <span className="tier">{c.pack === 'core' ? '기본 포함' : '디자인 팩(출시 예정)'}</span>
              </div>
              <div className={`ld-colgrid ${dark ? 'dark' : ''}`} style={{ background: PREVIEW_BG[c.id] }}>
                {c.showcase.map((s) => {
                  const seed = { ...s, design: c.id };
                  const v = WIDGET_REGISTRY[s.type].variants.find((x) => x.id === s.variant)?.label;
                  return (
                    <a key={`${s.type}-${s.variant}`} href={`/app?add=${s.type}&variant=${s.variant}&design=${c.id}&color=${s.color}`} data-testid={`add-${c.id}-${s.type}`}>
                      <MiniWidget seed={seed} bw={380} bh={320} label={`${c.label} ${v}`} />
                      <span className="cap">
                        <b>{v}</b>
                        <span>{WIDGET_REGISTRY[s.type].label} 위젯으로 시작</span>
                      </span>
                    </a>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </Page>
  );
}

export function PricingPage() {
  return (
    <Page current="/pricing">
      <div className="ld-pagehead">
        <h1>무료 이용 안내</h1>
        <p>DASH STUDIO의 모든 기능은 가입 없이 무료입니다. 결제 기능은 없으며, 유료 요금제도 판매하지 않습니다.</p>
      </div>
      <section className="ld-sec" aria-label="무료 이용 범위">
        <FreeScope />
      </section>
      <section className="ld-sec" aria-labelledby="faq-title">
        <h2 id="faq-title">자주 묻는 질문</h2>
        <Faq />
      </section>
    </Page>
  );
}
