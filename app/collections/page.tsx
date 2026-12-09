import type { Metadata } from 'next';
import { CollectionsPage } from '@/landing/pages';

export const metadata: Metadata = { title: '디자인 컬렉션', alternates: { canonical: '/collections' }, description: '위젯 디자인 컬렉션 7종과 표면 재질' };

export default function P() {
  return <CollectionsPage />;
}
