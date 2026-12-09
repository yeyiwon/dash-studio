import type { Metadata } from 'next';
import { OgCard } from '@/landing/OgCard';

export const metadata: Metadata = { title: '공유 미리보기', robots: { index: false, follow: false } };

export default function P() {
  return <OgCard />;
}
