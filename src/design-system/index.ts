// Widget Design System
//
// 위젯 한 개의 겉모습은 다음 네 층이 겹쳐 정해진다. 서로 독립적이어서 하나를 바꿔도 다른 층과
// 데이터·배치는 그대로다.
//   Canvas Theme  — 대시보드 배경·머리글·간격 (theme-engine.resolveTheme)
//   Collection    — 위젯의 디자인 정체성: 타이포그래피, 제목 형식, 그래프 모양, 기본 재질
//   Material      — 표면: matte · solid(강조색 면) · glass · pearl · dark
//   Accent        — 강조색 (widget.style.color)
// Chart Variant(위젯의 variant)·Size·Data·Layout은 각각 위젯 정의·placement·data·layout-engine에 있다.
//
// 출력(PNG)과 화면이 같도록 backdrop-filter·SVG filter를 쓰지 않는다. 유리·발광은 반투명 면,
// 그라디언트, 겹친 선으로 표현한다.
import type { CollectionId, ColorKey, MaterialId, WidgetInstance } from '@/shared-types';
import type { ColorRamp, DashboardTheme } from '@/theme-engine';

export interface CollectionDef {
  id: CollectionId;
  label: string;
  description: string;
  material: Exclude<MaterialId, 'auto'>;
  /** 갤러리에서 이 컬렉션을 소개할 때 쓰는 강조색 */
  accents: ColorKey[];
}

export const COLLECTIONS: CollectionDef[] = [
  { id: 'chromatic', label: 'Chromatic Bento', description: '강조색 면 위의 굵은 숫자, 캡슐 막대', material: 'solid', accents: ['lime', 'orange', 'yellow', 'ice', 'pink'] },
  { id: 'pearl', label: 'Pearl Optical', description: '진주광 표면, 가는 숫자, 빛나는 그라디언트', material: 'pearl', accents: ['ice', 'amethyst', 'teal'] },
  { id: 'swiss', label: 'Swiss Editorial', description: '번호 붙은 제목, 직각, 강한 숫자, 괘선', material: 'matte', accents: ['coral', 'graphite', 'ice'] },
  { id: 'orbital', label: 'Orbital Dark', description: '검은 면 위 네온 곡선과 발광', material: 'dark', accents: ['lime', 'ice', 'pink', 'orange'] },
];

/** 아직 구현하지 않은 컬렉션 (갤러리에 '준비 중'으로만 보인다) */
export const PLANNED_COLLECTIONS = ['Soft Organic', 'Graphic Modernism'];

export const MATERIALS: { id: MaterialId; label: string }[] = [
  { id: 'auto', label: '기본' },
  { id: 'matte', label: '무광' },
  { id: 'solid', label: '컬러 면' },
  { id: 'glass', label: '유리' },
  { id: 'pearl', label: '진주' },
  { id: 'dark', label: '다크' },
];

export const ACCENTS: { key: ColorKey; label: string }[] = [
  { key: 'ice', label: '아이스 블루' },
  { key: 'amethyst', label: '아메시스트' },
  { key: 'teal', label: '틸' },
  { key: 'lime', label: '라임' },
  { key: 'yellow', label: '옐로' },
  { key: 'orange', label: '오렌지' },
  { key: 'coral', label: '코랄' },
  { key: 'pink', label: '핑크' },
  { key: 'graphite', label: '그래파이트' },
];

export function collectionOf(w: WidgetInstance, canvasDefault: CollectionId): CollectionId {
  const d = w.style.design;
  return d && d !== 'auto' ? d : canvasDefault;
}

export function materialOf(w: WidgetInstance, collection: CollectionId): Exclude<MaterialId, 'auto'> {
  const m = w.style.material;
  return m && m !== 'auto' ? m : COLLECTIONS.find((c) => c.id === collection)!.material;
}

// ── 색 계산 ─────────────────────────────────────────────
function rgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (hex: string, a: number) => `rgba(${rgb(hex).join(', ')}, ${a})`;
function lum(hex: string) {
  const c = rgb(hex).map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function mix(a: string, b: string, t: number) {
  const A = rgb(a);
  const B = rgb(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** 네온: 어두운 면 위에서 잘 보이도록 밝힌 강조색 */
const neon = (hex: string) => mix(hex, '#FFFFFF', 0.18);

// ── 위젯 테마 ────────────────────────────────────────────
/**
 * 캔버스 테마 + 위젯의 컬렉션·재질·강조색 → 위젯 하나가 쓰는 테마.
 * 위젯 컴포넌트는 이 테마의 색·표면·그래프 토큰만 읽는다.
 */
export function widgetTheme(canvas: DashboardTheme, w: WidgetInstance, canvasDefault: CollectionId, index: number): DashboardTheme {
  const collection = collectionOf(w, canvasDefault);
  const material = materialOf(w, collection);
  const accent = canvas.palette[w.style.color] ?? canvas.palette.ice;
  const r = canvas.radius.widget;

  // 1) 컬렉션: 타이포그래피 · 제목 · 그래프 모양
  let t: DashboardTheme = { ...canvas, frame: { ...canvas.frame, index: index + 1 }, chart: { ...canvas.chart } };
  if (collection === 'chromatic') {
    t = {
      ...t,
      numberWeight: Math.max(canvas.numberWeight, 760),
      numberTracking: '-0.055em',
      radius: { widget: r + 8, inner: 14 },
      frame: { ...t.frame, titleStyle: 'label', titleSize: 15, titleWeight: 700 },
      chart: { barEnd: 'capsule', stroke: 4, area: 'flat', grid: 'none', glow: false },
    };
  } else if (collection === 'pearl') {
    t = {
      ...t,
      numberWeight: Math.min(canvas.numberWeight, 360),
      numberTracking: '-0.045em',
      radius: { widget: r, inner: Math.min(12, r) },
      frame: { ...t.frame, titleStyle: 'plain', titleSize: 16, titleWeight: 550 },
      chart: { barEnd: 'round', stroke: 2.5, area: 'gradient', grid: 'dashed', glow: false },
    };
  } else if (collection === 'swiss') {
    t = {
      ...t,
      numberWeight: 800,
      numberTracking: '-0.065em',
      radius: { widget: Math.min(r, 2), inner: 0 },
      frame: { ...t.frame, titleStyle: 'index', titleSize: 13, titleWeight: 750 },
      chart: { barEnd: 'square', stroke: 2, area: 'none', grid: 'solid', glow: false },
      shadow: { widget: 'none' },
      // 절제된 팔레트: 잉크 · 신호 빨강 · 회색 단계
      categorical: ['#151823', '#E5432F', '#8C909C', '#C8CBD3', '#565B68', '#F2A08F'],
    };
  } else if (collection === 'orbital') {
    t = {
      ...t,
      numberWeight: Math.min(canvas.numberWeight, 300),
      numberTracking: '-0.04em',
      radius: { widget: r, inner: Math.min(10, r) },
      frame: { ...t.frame, titleStyle: 'label', titleSize: 14, titleWeight: 600 },
      chart: { barEnd: 'round', stroke: 2.5, area: 'gradient', grid: 'dashed', glow: true },
    };
  }

  // 2) 재질: 표면 · 글자색 · 강조색 램프
  const light = { ink: '#151823', inkSoft: '#3A3F4E', muted: '#7A8091', hairline: '#E6E8EE', track: '#ECEEF3' };
  const withColors = (c: Partial<DashboardTheme['color']>, ramp: ColorRamp, frame: Partial<DashboardTheme['frame']>, extra: Partial<DashboardTheme> = {}): DashboardTheme => ({
    ...t,
    ...extra,
    color: { ...t.color, ...light, ...c },
    palette: { ...t.palette, [w.style.color]: ramp },
    frame: { ...t.frame, titleColor: c.ink ?? light.ink, ...frame },
  });

  switch (material) {
    case 'solid': {
      // 강조색 면. 글자·그래프는 면 위에서 읽히는 잉크색(밝은 면=검정, 어두운 면=흰색)
      const onLight = lum(accent.solid) > 0.4;
      const ink = onLight ? '#11130F' : '#FFFFFF';
      const ramp: ColorRamp = { solid: ink, soft: rgba(onLight ? '#11130F' : '#FFFFFF', 0.2), ink };
      return withColors(
        { surface: accent.solid, ink, inkSoft: rgba(onLight ? '#11130F' : '#FFFFFF', 0.82), muted: rgba(onLight ? '#11130F' : '#FFFFFF', 0.62), hairline: rgba(onLight ? '#11130F' : '#FFFFFF', 0.16), track: rgba(onLight ? '#11130F' : '#FFFFFF', 0.16), positive: ink, negative: ink },
        ramp,
        { background: accent.solid, border: 'none', sheen: 'linear-gradient(160deg, rgba(255,255,255,0.22), transparent 42%)' },
        { categorical: [ink, rgba(onLight ? '#11130F' : '#FFFFFF', 0.62), rgba(onLight ? '#11130F' : '#FFFFFF', 0.4), rgba(onLight ? '#11130F' : '#FFFFFF', 0.25), rgba(onLight ? '#11130F' : '#FFFFFF', 0.14)], shadow: { widget: `0 18px 40px -22px ${rgba(accent.solid, 0.9)}` } },
      );
    }
    case 'pearl':
      return withColors(
        { surface: '#FFFFFF', inkSoft: '#434A5C', muted: '#868DA0', hairline: 'rgba(120, 130, 170, 0.18)', track: 'rgba(130, 140, 180, 0.14)' },
        accent,
        {
          background: 'linear-gradient(145deg, #FFFFFF 0%, #F6F4FB 38%, #EEF3FB 70%, #F8F2F5 100%)',
          border: '1px solid rgba(255,255,255,0.9)',
          sheen: 'radial-gradient(120% 70% at 18% -10%, rgba(255,255,255,0.95), transparent 55%), radial-gradient(90% 60% at 110% 110%, rgba(190, 170, 240, 0.18), transparent 60%), radial-gradient(70% 50% at -10% 110%, rgba(150, 200, 245, 0.16), transparent 60%)',
          titleColor: '#3A3F4E',
        },
        { shadow: { widget: 'inset 0 1px 0 rgba(255,255,255,1), inset 0 -10px 30px -18px rgba(120, 110, 180, 0.25), 0 1px 2px rgba(40, 40, 80, 0.06), 0 28px 50px -28px rgba(70, 70, 140, 0.45)' } },
      );
    case 'glass':
      return withColors(
        { surface: 'rgba(255,255,255,0.5)', inkSoft: '#3D4456', muted: '#6E7588', hairline: 'rgba(255,255,255,0.7)', track: 'rgba(255,255,255,0.55)' },
        accent,
        {
          background: 'linear-gradient(150deg, rgba(255,255,255,0.72), rgba(255,255,255,0.32))',
          border: '1px solid rgba(255,255,255,0.85)',
          sheen: 'linear-gradient(115deg, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0) 32%), radial-gradient(80% 60% at 100% 0%, rgba(255,255,255,0.4), transparent 60%)',
        },
        { shadow: { widget: 'inset 0 1px 0 rgba(255,255,255,0.95), 0 20px 44px -26px rgba(40, 50, 100, 0.45)' } },
      );
    case 'dark': {
      const n = neon(accent.solid);
      return withColors(
        { surface: '#0E1017', ink: '#F3F5FA', inkSoft: '#C4C9D6', muted: '#7D8497', hairline: 'rgba(255,255,255,0.08)', track: 'rgba(255,255,255,0.08)', positive: '#5BE3A8', negative: '#FF7A7A' },
        { solid: n, soft: rgba(n, 0.18), ink: n },
        {
          background: 'radial-gradient(120% 80% at 0% 0%, #1A1D2A 0%, #0E1017 55%), #0E1017',
          border: '1px solid rgba(255,255,255,0.07)',
          sheen: `radial-gradient(70% 50% at 100% 100%, ${rgba(n, 0.12)}, transparent 70%)`,
          titleColor: '#AEB4C4',
        },
        { categorical: [n, '#8A7CFF', '#41D1C3', '#7D8497', '#FFB15E', '#FF7A7A'], shadow: { widget: '0 1px 0 rgba(255,255,255,0.04) inset, 0 24px 50px -26px rgba(0,0,0,0.7)' } },
      );
    }
    default: // matte
      return withColors(
        { surface: collection === 'swiss' ? '#FFFFFF' : '#FFFFFF' },
        accent,
        collection === 'swiss'
          ? { background: '#FFFFFF', border: '1px solid rgba(21, 24, 35, 0.16)', sheen: 'none' }
          : { background: '#FFFFFF', border: 'none', sheen: 'none' },
      );
  }
}
