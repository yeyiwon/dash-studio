import type { Metadata } from 'next';
import { CollectionsPage } from '@/landing/pages';

export const metadata: Metadata = { title: '디자인 컬렉션 — DASH STUDIO', description: '위젯 디자인 컬렉션 6종' };

export default function P() {
  return <CollectionsPage />;
}
