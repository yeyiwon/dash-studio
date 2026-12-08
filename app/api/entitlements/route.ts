import { NextResponse } from 'next/server';
import { betaEntitlements } from '@/entitlements';

// 사용자 데이터는 받지도 저장하지도 않는다. 베타 권한만 돌려준다.
export const dynamic = 'force-dynamic';

export function GET() {
  return NextResponse.json(betaEntitlements(), { headers: { 'Cache-Control': 'no-store' } });
}
