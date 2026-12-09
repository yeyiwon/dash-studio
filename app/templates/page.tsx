import type { Metadata } from 'next';
import { TemplatesPage } from '@/landing/pages';

export const metadata: Metadata = { title: '템플릿', alternates: { canonical: '/templates' }, description: '업무별 템플릿 8종과 업무 보고 프리셋 6종' };

export default function P() {
  return <TemplatesPage />;
}
