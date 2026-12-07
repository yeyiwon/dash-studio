// 대시보드(결과물) 디자인 시스템. 편집기 UI 토큰(src/editor/editor.css)과 분리되어 있다.
import type { ColorKey, DashboardMeta, DashboardStyle } from '@/shared-types';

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
  /** 큰 숫자의 굵기 */
  numberWeight: number;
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
  numberWeight: 650,
  shadow: {
    widget: '0 1px 2px rgba(21, 24, 35, 0.04), 0 14px 32px -16px rgba(21, 24, 35, 0.16)',
  },
  space: { padX: 64, padTop: 52, padBottom: 52, header: 92, headerGap: 28, gap: 24 },
};

const themes: Record<string, DashboardTheme> = { [pearlReport.id]: pearlReport };

export function getTheme(id: string): DashboardTheme {
  return themes[id] ?? pearlReport;
}

// ── 대시보드 스타일(배경·곡률·간격·숫자) ─────────────────────
export const BACKGROUNDS: { id: string; label: string; color: string; glow: string }[] = [
  { id: 'pearl', label: '펄', color: pearlReport.color.background, glow: pearlReport.color.backgroundGlow },
  { id: 'paper', label: '종이', color: '#F7F5F0', glow: 'radial-gradient(1400px 800px at 0% 0%, rgba(255,255,255,0.7), transparent 60%)' },
  { id: 'mist', label: '안개', color: '#E9EDF2', glow: 'linear-gradient(180deg, rgba(255,255,255,0.55), transparent 70%)' },
  { id: 'sand', label: '모래', color: '#F1EAE0', glow: 'radial-gradient(1100px 700px at 100% 0%, rgba(240, 196, 160, 0.28), transparent 60%)' },
  {
    id: 'aurora',
    label: '오로라',
    color: '#EEF0F8',
    glow: 'radial-gradient(900px 600px at 10% 0%, rgba(120, 190, 255, 0.36), transparent 60%), radial-gradient(800px 600px at 90% 20%, rgba(200, 150, 255, 0.32), transparent 60%), radial-gradient(900px 700px at 50% 110%, rgba(110, 220, 200, 0.3), transparent 60%)',
  },
  { id: 'white', label: '흰색', color: '#FFFFFF', glow: 'linear-gradient(transparent, transparent)' },
];

export const NUMBER_WEIGHT: Record<DashboardStyle['numberStyle'], { label: string; weight: number }> = {
  light: { label: '가늘게', weight: 300 },
  regular: { label: '보통', weight: 500 },
  semibold: { label: '기본', weight: 650 },
  bold: { label: '굵게', weight: 760 },
};

export const DEFAULT_STYLE: DashboardStyle = { background: 'pearl', radius: 22, gap: 24, numberStyle: 'semibold' };

/** 한 번에 바꾸는 스타일 묶음. 아직 그래프 표현까지 바꾸는 '테마'는 아니다 */
export const STYLE_PRESETS: { id: string; label: string; style: DashboardStyle }[] = [
  { id: 'pearl', label: 'Pearl 기본', style: DEFAULT_STYLE },
  { id: 'editorial', label: '에디토리얼', style: { background: 'paper', radius: 4, gap: 14, numberStyle: 'bold' } },
  { id: 'soft-bento', label: '소프트 벤토', style: { background: 'aurora', radius: 34, gap: 28, numberStyle: 'semibold' } },
  { id: 'calm', label: '차분한 미니멀', style: { background: 'mist', radius: 14, gap: 20, numberStyle: 'light' } },
];

const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));

/** 테마 + 대시보드 스타일을 합친 최종 테마. 렌더러·배치·출력이 모두 이것을 쓴다 */
export function resolveTheme(meta: Pick<DashboardMeta, 'themeId' | 'style'>): DashboardTheme {
  const base = getTheme(meta.themeId);
  const st = { ...DEFAULT_STYLE, ...meta.style };
  const preset = BACKGROUNDS.find((b) => b.id === st.background);
  const hex = /^#[0-9a-f]{6}$/i.test(st.background) ? st.background : null;
  return {
    ...base,
    color: {
      ...base.color,
      background: preset?.color ?? hex ?? base.color.background,
      backgroundGlow: preset?.glow ?? 'linear-gradient(transparent, transparent)',
    },
    radius: { ...base.radius, widget: clampN(st.radius, 0, 44), inner: Math.min(base.radius.inner, clampN(st.radius, 0, 44)) },
    space: { ...base.space, gap: clampN(st.gap, 8, 48) },
    numberWeight: NUMBER_WEIGHT[st.numberStyle]?.weight ?? base.numberWeight,
  };
}
