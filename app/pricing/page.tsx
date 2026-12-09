import type { Metadata } from 'next';
import { PricingPage } from '@/landing/pages';

export const metadata: Metadata = { title: '무료 이용 안내', alternates: { canonical: '/pricing' }, description: 'DASH STUDIO는 가입 없이 모든 기능을 무료로 씁니다. 결제 기능이 없습니다.' };

export default function P() {
  return <PricingPage />;
}
