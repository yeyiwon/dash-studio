// 요금 구조 (가설). 결제는 아직 연결하지 않았다 — 'planned' 요금제는 구매 버튼을 보여 주지 않는다.
// 가격은 출시 전 사용자 테스트로 검증할 가설값이다.
export type PlanId = 'free' | 'design-pack' | 'studio-pro';
export type FeatureId =
  | 'editor' // 편집기·자동 배치·데이터 편집·로컬 저장
  | 'export-basic' // PNG·JPG (기본 해상도)
  | 'export-pro' // 4K·인쇄 300DPI·PDF·여러 쪽
  | 'brand-free' // 출력물에서 DASH STUDIO 표기 숨기기
  | 'pack:core' // 기본 컬렉션 7종
  | 'pack:extra'; // 이후 판매할 추가 디자인 팩 (아직 없음)

export interface PlanDef {
  id: PlanId;
  label: string;
  priceLabel: string;
  cadence?: string;
  /** 원 단위 가설 가격. 0 = 무료 */
  priceKrw: number;
  status: 'available' | 'planned';
  description: string;
  includes: string[];
  features: FeatureId[];
}

export const PLANS: PlanDef[] = [
  {
    id: 'free',
    label: 'Free',
    priceLabel: '0원',
    priceKrw: 0,
    status: 'available',
    description: '가입 없이 지금 바로. 베타 기간에는 아래 모든 기능을 무료로 씁니다.',
    includes: ['위젯 26종, 그래프 디자인 105가지, 재질 9가지', '자동 배치와 직접 편집', '엑셀·CSV 가져오기', '이 브라우저에 자동 저장', 'PNG·JPG·PDF·PowerPoint 출력'],
    features: ['editor', 'export-basic', 'export-pro', 'pack:core'],
  },
  {
    id: 'design-pack',
    label: 'Design Pack',
    priceLabel: '4,900원',
    cadence: '팩 하나, 한 번 결제',
    priceKrw: 4900,
    status: 'planned',
    description: '새 디자인 컬렉션을 하나씩 따로 구입하는 방식입니다.',
    includes: ['컬렉션 하나의 전체 위젯 디자인', '기존 프로젝트에 바로 적용', '구입한 팩은 계속 사용'],
    features: ['pack:extra'],
  },
  {
    id: 'studio-pro',
    label: 'Studio Pro',
    priceLabel: '9,900원',
    cadence: '매월',
    priceKrw: 9900,
    status: 'planned',
    description: '자주 보고서를 만드는 사람을 위한 요금제입니다.',
    includes: ['모든 디자인 팩', '출력물의 DASH STUDIO 표기 숨기기', '고해상도·여러 쪽 출력', '새 기능 먼저 사용'],
    features: ['editor', 'export-basic', 'export-pro', 'brand-free', 'pack:core', 'pack:extra'],
  },
];
