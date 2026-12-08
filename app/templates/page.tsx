import type { Metadata } from 'next';
import { TemplatesPage } from '@/landing/pages';

export const metadata: Metadata = { title: '템플릿 — DASH STUDIO', description: '업무별 대시보드 템플릿 8종' };

export default function P() {
  return <TemplatesPage />;
}
