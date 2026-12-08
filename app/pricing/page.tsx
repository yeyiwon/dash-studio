import type { Metadata } from 'next';
import { PricingPage } from '@/landing/pages';

export const metadata: Metadata = { title: '요금 — DASH STUDIO', description: '베타 무료, 출시 예정 요금제' };

export default function P() {
  return <PricingPage />;
}
