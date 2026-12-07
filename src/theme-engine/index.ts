// 대시보드(결과물) 디자인 시스템. 편집기 UI 토큰(src/editor/editor.css)과 분리되어 있다.
import type { ColorKey } from '@/shared-types';

export interface ColorRamp {
  solid: string;
  soft: string; // 10~14% tint
  ink: string; // 같은 계열의 진한 글자색
}

export interface DashboardTheme {
  id: string;
  name: string;
  canvas: { width: number; height: number };
  font: string;
  color: {
    background: string;
    backgroundGlow: string;
    surface: string;
    ink: string;
    inkSoft: string;
    muted: string;
    hairline: string;
    track: string;
    positive: string;
    negative: string;
  };
  palette: Record<ColorKey, ColorRamp>;
  /** donut 등 다계열 그래프에 쓰는 순서 */
  categorical: string[];
  radius: { widget: number; inner: number };
  shadow: { widget: string };
  space: { padX: number; padTop: number; padBottom: number; header: number; headerGap: number; gap: number };
}

export const pearlReport: DashboardTheme = {
  id: 'pearl-report',
  name: 'Pearl Report',
  canvas: { width: 1920, height: 1080 },
  font: "'Pretendard Variable', Pretendard, 'Noto Sans CJK KR', system-ui, sans-serif",
  color: {
    background: '#F2F3F7',
    backgroundGlow:
      'radial-gradient(1200px 700px at 0% 0%, rgba(176, 205, 240, 0.32), transparent 60%), radial-gradient(900px 600px at 100% 100%, rgba(196, 184, 240, 0.26), transparent 62%)',
    surface: '#FFFFFF',
    ink: '#151823',
    inkSoft: '#3A3F4E',
    muted: '#7A8091',
    hairline: '#E6E8EE',
    track: '#ECEEF3',
    positive: '#1F9D7A',
    negative: '#D9534F',
  },
  palette: {
    ice: { solid: '#3E86E0', soft: 'rgba(62, 134, 224, 0.14)', ink: '#1F5FAF' },
    amethyst: { solid: '#8A73E8', soft: 'rgba(138, 115, 232, 0.14)', ink: '#5B45B8' },
    teal: { solid: '#22A7A0', soft: 'rgba(34, 167, 160, 0.14)', ink: '#13756F' },
    graphite: { solid: '#4A5163', soft: 'rgba(74, 81, 99, 0.12)', ink: '#2C3140' },
    coral: { solid: '#E7775E', soft: 'rgba(231, 119, 94, 0.14)', ink: '#B04A33' },
  },
  categorical: ['#3E86E0', '#8A73E8', '#22A7A0', '#9AA3B5', '#E7A35E', '#E7775E'],
  radius: { widget: 22, inner: 10 },
  shadow: {
    widget: '0 1px 2px rgba(21, 24, 35, 0.04), 0 14px 32px -16px rgba(21, 24, 35, 0.16)',
  },
  space: { padX: 64, padTop: 52, padBottom: 52, header: 92, headerGap: 28, gap: 24 },
};

const themes: Record<string, DashboardTheme> = { [pearlReport.id]: pearlReport };

export function getTheme(id: string): DashboardTheme {
  return themes[id] ?? pearlReport;
}
