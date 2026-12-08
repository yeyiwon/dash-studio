import type { Metadata } from 'next';
import { Landing } from '@/landing/Landing';

export const metadata: Metadata = {
  title: 'DASH STUDIO — 위젯을 고르면 대시보드가 완성됩니다',
  description: '숫자와 그래프 위젯을 골라 담으면 자동으로 배치되는 대시보드 스튜디오. 가입 없이 쓰고, 데이터는 브라우저 안에서만 처리합니다.',
};

export default function Home() {
  return <Landing />;
}
