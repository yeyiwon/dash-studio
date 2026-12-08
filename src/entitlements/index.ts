// 사용 권한(entitlement). 유료 기능의 판단은 클라이언트 설정이 아니라 서버가 발급한 권한으로만 한다.
//
// 지금(베타)은 서버가 모든 사용자에게 같은 'beta' 권한을 준다. 결제를 붙일 때는
//   1) 결제 제공자의 웹훅을 서버에서 검증해 계정별 권한을 저장하고,
//   2) /api/entitlements 가 로그인한 계정의 권한을 서명된 응답으로 돌려주며,
//   3) 유료 디자인 팩의 자원(위젯 디자인 코드·에셋)은 권한을 확인한 서버 응답으로만 내려준다.
// 브라우저 저장소(localStorage 등)의 값으로 권한을 열지 않는다 — 이 모듈은 그런 입력을 받지 않는다.
import type { FeatureId, PlanId } from './plans';

export interface Entitlements {
  plan: PlanId | 'beta';
  features: FeatureId[];
  /** 권한을 발급한 곳. 'server' 외의 값은 신뢰하지 않는다 */
  source: 'server';
  issuedAt: string;
  note: string;
}

/** 서버에서만 호출한다 (app/api/entitlements/route.ts) */
export function betaEntitlements(now = new Date()): Entitlements {
  return {
    plan: 'beta',
    features: ['editor', 'export-basic', 'export-pro', 'pack:core'],
    source: 'server',
    issuedAt: now.toISOString(),
    note: '베타 기간: 기본 기능 전체 무료. 결제·계정 기능은 아직 없습니다.',
  };
}

/** 기본(무료) 기능은 서버 응답이 없어도 쓸 수 있다. 그 밖의 기능은 서버가 준 권한이 있어야 한다 */
const ALWAYS: FeatureId[] = ['editor', 'export-basic', 'pack:core'];

export function canUse(feature: FeatureId, ent: Entitlements | null): boolean {
  if (ALWAYS.includes(feature)) return true;
  if (!ent || ent.source !== 'server') return false;
  return ent.features.includes(feature);
}

export function isEntitlements(v: unknown): v is Entitlements {
  const e = v as Entitlements;
  return !!e && typeof e === 'object' && e.source === 'server' && Array.isArray(e.features) && typeof e.plan === 'string';
}
