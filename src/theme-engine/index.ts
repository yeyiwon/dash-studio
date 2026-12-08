// 대시보드(결과물) 디자인 시스템. 편집기 UI 토큰(src/editor/editor.css)과 분리되어 있다.
import type { ColorKey, DashboardMeta, DashboardStyle, EditCanvasId } from '@/shared-types';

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
  /** 큰 숫자의 굵기·자간 */
  numberWeight: number;
  numberTracking: string;
  /** 위젯 카드 표면과 제목 */
  frame: {
    background: string;
    border: string;
    /** 표면 위 하이라이트(진주광·유리 반사). 없으면 'none' */
    sheen: string;
    titleStyle: 'plain' | 'label' | 'index';
    titleColor: string;
    titleSize: number;
    titleWeight: number;
    /** Swiss 등 번호를 붙이는 제목용 순번 */
    index: number;
  };
  /** 그래프 표현 토큰 — 수치의 의미는 그대로, 모양만 바뀐다 */
  chart: {
    barEnd: 'square' | 'round' | 'capsule';
    stroke: number;
    area: 'gradient' | 'flat' | 'none';
    grid: 'dashed' | 'solid' | 'none';
    /** 네온 발광: 필터 대신 굵고 옅은 선을 겹쳐 그린다(출력과 화면이 같도록) */
    glow: boolean;
  };
  shadow: { widget: string };
  space: { padX: number; padTop: number; padBottom: number; header: number; headerGap: number; gap: number };
  /** 캔버스 배경이 어두운가 (머리글 글자색 결정) */
  canvasDark?: boolean;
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
    lime: { solid: '#B7E34A', soft: 'rgba(160, 205, 50, 0.18)', ink: '#4F6E05' },
    orange: { solid: '#FF7A2F', soft: 'rgba(255, 122, 47, 0.15)', ink: '#B4460A' },
    yellow: { solid: '#F6C63A', soft: 'rgba(240, 190, 40, 0.18)', ink: '#8A6400' },
    pink: { solid: '#F06BA8', soft: 'rgba(240, 107, 168, 0.15)', ink: '#A8326B' },
  },
  categorical: ['#3E86E0', '#8A73E8', '#22A7A0', '#9AA3B5', '#E7A35E', '#E7775E'],
  radius: { widget: 22, inner: 10 },
  numberWeight: 650,
  numberTracking: '-0.035em',
  frame: { background: '#FFFFFF', border: 'none', sheen: 'none', titleStyle: 'plain', titleColor: '#151823', titleSize: 17, titleWeight: 600, index: 0 },
  chart: { barEnd: 'round', stroke: 2.5, area: 'gradient', grid: 'dashed', glow: false },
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
  { id: 'night', label: '밤', color: '#0B0D13', glow: 'radial-gradient(1000px 700px at 15% 0%, rgba(70, 90, 200, 0.28), transparent 60%), radial-gradient(900px 700px at 100% 100%, rgba(160, 60, 200, 0.2), transparent 60%)' },
  { id: 'graphite', label: '그래파이트', color: '#1C1F27', glow: 'linear-gradient(180deg, rgba(255,255,255,0.04), transparent 60%)' },
];

/** 편집 캔버스 크기. 클수록 위젯을 더 많이 넣을 수 있다 */
export const EDIT_CANVASES: { id: EditCanvasId; label: string; size: { width: number; height: number } }[] = [
  { id: 'hd', label: '16:9 · 1920×1080', size: { width: 1920, height: 1080 } },
  { id: 'qhd', label: '16:9 · 2560×1440', size: { width: 2560, height: 1440 } },
  { id: '4:3', label: '4:3 · 1920×1440', size: { width: 1920, height: 1440 } },
  { id: '1:1', label: '1:1 · 1600×1600', size: { width: 1600, height: 1600 } },
  { id: 'a4-landscape', label: 'A4 가로', size: { width: 2339, height: 1654 } },
  { id: 'a4-portrait', label: 'A4 세로', size: { width: 1654, height: 2339 } },
];

/** 어두운 배경이면 머리글 글자를 밝게 */
export const DARK_BACKGROUNDS = new Set(['night', 'graphite']);

export const NUMBER_WEIGHT: Record<DashboardStyle['numberStyle'], { label: string; weight: number }> = {
  light: { label: '가늘게', weight: 300 },
  regular: { label: '보통', weight: 500 },
  semibold: { label: '기본', weight: 650 },
  bold: { label: '굵게', weight: 760 },
};

export const DEFAULT_STYLE: DashboardStyle = { background: 'pearl', radius: 24, gap: 24, numberStyle: 'semibold', collection: 'pearl' };

/** 한 번에 바꾸는 스타일 묶음. 아직 그래프 표현까지 바꾸는 '테마'는 아니다 */
export const STYLE_PRESETS: { id: string; label: string; style: DashboardStyle }[] = [
  { id: 'pearl', label: 'Pearl 기본', style: DEFAULT_STYLE },
  { id: 'editorial', label: '에디토리얼', style: { background: 'paper', radius: 4, gap: 14, numberStyle: 'bold' } },
  { id: 'soft-bento', label: '소프트 벤토', style: { background: 'aurora', radius: 34, gap: 28, numberStyle: 'semibold' } },
  { id: 'calm', label: '차분한 미니멀', style: { background: 'mist', radius: 14, gap: 20, numberStyle: 'light' } },
];

export function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));

/** 테마 + 대시보드 스타일을 합친 최종 테마. 렌더러·배치·출력이 모두 이것을 쓴다 */
export function resolveTheme(meta: Pick<DashboardMeta, 'themeId' | 'style'>): DashboardTheme {
  const base = getTheme(meta.themeId);
  const st = { ...DEFAULT_STYLE, ...meta.style };
  const preset = BACKGROUNDS.find((b) => b.id === st.background);
  const hex = /^#[0-9a-f]{6}$/i.test(st.background) ? st.background : null;
  const dark = DARK_BACKGROUNDS.has(st.background) || (!!hex && luminance(hex) < 0.35);
  const canvas = EDIT_CANVASES.find((c) => c.id === st.canvas)?.size ?? base.canvas;
  return {
    ...base,
    canvas,
    color: {
      ...base.color,
      ...(dark ? { ink: '#F2F4F8', inkSoft: '#C9CDD8', muted: '#8C92A4' } : {}),
      background: preset?.color ?? hex ?? base.color.background,
      backgroundGlow: preset?.glow ?? 'linear-gradient(transparent, transparent)',
    },
    radius: { ...base.radius, widget: clampN(st.radius, 0, 44), inner: Math.min(base.radius.inner, clampN(st.radius, 0, 44)) },
    space: { ...base.space, gap: clampN(st.gap, 8, 48) },
    numberWeight: NUMBER_WEIGHT[st.numberStyle]?.weight ?? base.numberWeight,
    canvasDark: dark,
  };
}

/** 전체 테마: 캔버스 스타일 + 기본 컬렉션. 레이아웃 틀과 독립적으로 조합한다 */
export const DESIGN_THEMES: { id: string; label: string; description: string; style: DashboardStyle }[] = [
  { id: 'pearl', label: 'Pearl Intelligence', description: '진주광 표면, 가는 숫자 — 프리미엄 업무 공간', style: { background: 'aurora', radius: 28, gap: 24, numberStyle: 'light', collection: 'pearl' } },
  { id: 'monochrome', label: 'Monochrome Precision', description: '흰 바탕, 괘선과 번호 — 흑백 인쇄에도 또렷', style: { background: 'white', radius: 2, gap: 16, numberStyle: 'bold', collection: 'swiss' } },
  { id: 'editorial', label: 'Editorial Paper', description: '종이 질감, 굵은 숫자 — 공식 보고서', style: { background: 'paper', radius: 6, gap: 18, numberStyle: 'bold', collection: 'swiss' } },
  { id: 'chromatic', label: 'Chromatic Bento', description: '강조색 면과 큰 숫자 — 성과 공유', style: { background: 'paper', radius: 32, gap: 20, numberStyle: 'bold', collection: 'chromatic' } },
  { id: 'organic', label: 'Soft Organic', description: '모래빛 바탕, 둥근 종이 면 — 개인·학습·웰니스', style: { background: 'sand', radius: 30, gap: 22, numberStyle: 'regular', collection: 'organic' } },
  { id: 'modern', label: 'Graphic Modernism', description: '원색 블록과 단단한 그림자 — 발표·포스터', style: { background: 'paper', radius: 4, gap: 26, numberStyle: 'bold', collection: 'modern' } },
  { id: 'command', label: 'Command Center', description: '어두운 화면, 선명한 신호색 — 상황판', style: { background: 'night', radius: 20, gap: 18, numberStyle: 'light', collection: 'orbital' } },
];

export const DENSITIES: { id: string; label: string; gap: number; hint: string }[] = [
  { id: 'airy', label: '여유', gap: 32, hint: '발표·인쇄' },
  { id: 'standard', label: '표준', gap: 24, hint: '일반 보고' },
  { id: 'dense', label: '밀집', gap: 14, hint: '많은 정보' },
];
