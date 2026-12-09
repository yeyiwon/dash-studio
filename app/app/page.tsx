import type { Metadata } from 'next';
import { App } from '@/studio/App';

export const metadata: Metadata = {
  title: '편집기',
  alternates: { canonical: '/app' }, description: '가입 없이 바로 쓰는 위젯 대시보드 편집기. 모든 데이터는 이 브라우저에만 저장됩니다.',
};

export default function EditorPage() {
  return <App />;
}
