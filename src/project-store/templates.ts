// 템플릿 = 위젯 구성 + 데이터 + 배치 의사 + 대시보드 스타일의 조합. 같은 엔진·렌더러를 쓴다.
import { SCHEMA_VERSION, type CollectionId, type DashboardMeta, type DashboardStyle, type MaterialId, type Project, type WidgetInstance, type WidgetType } from '@/shared-types';
import { autoOrder } from '@/layout-engine';
import { DEFAULT_CAPTURE, editLayout } from '@/canvas';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import { DEFAULT_STYLE } from '@/theme-engine';
import { demoProject } from './demo';

type Seed = { type: WidgetType; variant?: string; title?: string; importance?: 1 | 2 | 3; data?: Record<string, unknown>; color?: WidgetInstance['style']['color']; design?: CollectionId; material?: MaterialId; size?: 'auto' | 'small' | 'medium' | 'large' | 'wide' | 'tall' };

function build(id: string, name: string, dashboard: Omit<DashboardMeta, 'themeId'>, seeds: Seed[], style: DashboardStyle = DEFAULT_STYLE): Project {
  const widgets = seeds.map((s, i) => {
    const base = WIDGET_REGISTRY[s.type].create();
    return {
      id: `w-${i + 1}`,
      type: s.type,
      importance: s.importance ?? 2,
      ...base,
      variant: s.variant ?? base.variant,
      title: s.title ?? base.title,
      data: { ...base.data, ...s.data },
      style: { ...base.style, ...(s.color ? { color: s.color } : {}), ...(s.design ? { design: s.design } : {}), ...(s.material ? { material: s.material } : {}) },
      placement: { size: s.size ?? 'auto' },
    } as WidgetInstance;
  });
  const p: Project = {
    schemaVersion: SCHEMA_VERSION,
    id,
    name,
    dashboard: { ...dashboard, themeId: 'pearl-report', style },
    layoutMode: 'balanced',
    widgets: autoOrder(widgets),
    layout: undefined as unknown as Project['layout'],
    capture: DEFAULT_CAPTURE,
  };
  return { ...p, layout: editLayout(p) };
}

/** 같은 재무 데이터를 컬렉션만 바꿔 보여준다 — 데이터·배치는 동일 */
function financeIn(collection: CollectionId, style: Omit<DashboardStyle, 'collection'>, label: string): Project {
  const base = demoProject();
  const p: Project = { ...base, id: `finance-${collection}`, name: `재무 월간 보고 · ${label}`, dashboard: { ...base.dashboard, style: { ...style, collection } } };
  return { ...p, layout: editLayout(p) };
}

export const TEMPLATES: { id: string; label: string; description: string; group?: string; make: () => Project }[] = [
  {
    id: 'blank',
    label: '빈 화면',
    description: '위젯을 하나씩 직접 추가',
    make: () => build('blank', '새 대시보드', { title: '새 대시보드', period: '', subtitle: '', showDemoBadge: false }, []),
  },
  { id: 'finance', label: '재무 월간 보고', description: 'KPI · 추이 · 구성 · 예산', make: () => ({ ...demoProject(), dashboard: { ...demoProject().dashboard, style: DEFAULT_STYLE } }) },
  {
    id: 'personal',
    label: '개인 업무 공간',
    description: '시계 · 일정 · 할 일 · 로드맵 · 메모',
    make: () =>
      build(
        'personal',
        '나의 업무 공간',
        { title: '오늘의 작업 공간', period: '2026년 12월', subtitle: '개인 대시보드', showDemoBadge: true },
        [
          { type: 'clock', variant: 'analog', title: '서울' },
          { type: 'clock', title: '뉴욕', data: { timeZone: 'America/New_York' }, color: 'amethyst' },
          { type: 'calendar' },
          { type: 'checklist', importance: 3 },
          { type: 'timeline' },
          { type: 'text', variant: 'quote', title: '이번 주 문장', data: { text: '작게 시작해서 끝까지 해낸다', note: '나의 원칙' }, color: 'coral' },
        ],
        { background: 'aurora', radius: 30, gap: 24, numberStyle: 'semibold' },
      ),
  },
  {
    id: 'analytics',
    label: '데이터 분석',
    description: '지표 · 비교 · 패턴 · 상세 표',
    make: () =>
      build(
        'analytics',
        '주간 마케팅 성과',
        { title: '주간 마케팅 성과', period: '2026년 12월 1주', subtitle: '그로스팀', showDemoBadge: true },
        [
          { type: 'kpi', title: '방문자', importance: 3, data: { kind: 'count', countSuffix: '명', value: 8026, previous: 6680, series: [5200, 5900, 6100, 6680, 7400, 8026].map((v, i) => ({ label: `${i + 1}주`, value: v })) }, variant: 'sparkline' },
          { type: 'kpi', title: '전환율', data: { kind: 'percent', value: 3.8, previous: 3.4, series: [] }, color: 'teal' },
          { type: 'line', importance: 3 },
          { type: 'stacked' },
          { type: 'heatmap' },
          { type: 'table' },
        ],
        { background: 'paper', radius: 10, gap: 18, numberStyle: 'bold' },
      ),
  },
  {
    id: 'mixed',
    label: '컬렉션 혼합',
    group: '디자인 비교',
    description: '라임 숫자 · 오렌지 분절 막대 · 진주 자금 · 네온 곡선 · 유리 캘린더',
    make: () =>
      build(
        'mixed',
        '혼합 디자인 대시보드',
        { title: '이번 달 한눈에', period: '2026년 12월', subtitle: 'MIXED COLLECTION', showDemoBadge: true },
        [
          { type: 'kpi', variant: 'large', title: '당월 매출', importance: 3, design: 'chromatic', color: 'lime', data: { kind: 'currency', value: 1_280_000_000, previous: 1_200_000_000 } },
          { type: 'kpi', variant: 'sparkline', title: '가용 자금', design: 'pearl', color: 'amethyst', data: { kind: 'currency', value: 3_460_000_000, previous: 3_120_000_000, series: [2.7, 2.9, 3.0, 3.12, 3.3, 3.46].map((v, i) => ({ label: `${7 + i}월`, value: Math.round(v * 1e9) })) } },
          { type: 'line', variant: 'smooth', title: '방문자 추이', design: 'orbital', color: 'lime', importance: 3 },
          { type: 'bar', variant: 'segmented', title: '주간 주문', design: 'chromatic', color: 'orange', data: { kind: 'count', countSuffix: '건', series: [42, 58, 51, 66, 73, 81].map((v, i) => ({ label: `${i + 1}주`, value: v })) } },
          { type: 'progress', variant: 'semi', title: '분기 목표', design: 'chromatic', color: 'yellow', data: { current: 72, target: 100, unitLabel: '%p' } },
          { type: 'calendar', variant: 'month', title: '12월 일정', design: 'pearl', material: 'glass', color: 'ice' },
          { type: 'text', variant: 'headline', title: 'NOTE', design: 'swiss', color: 'graphite', data: { text: '작게, 정확하게, 끝까지.', note: '이번 달 원칙' } },
        ],
        { background: 'aurora', radius: 28, gap: 22, numberStyle: 'semibold', collection: 'pearl' },
      ),
  },
  { id: 'finance-chromatic', label: '재무 · Chromatic Bento', group: '디자인 비교', description: '같은 데이터, 강조색 면과 굵은 숫자', make: () => financeIn('chromatic', { background: 'paper', radius: 32, gap: 20, numberStyle: 'bold' }, 'Chromatic Bento') },
  { id: 'finance-pearl', label: '재무 · Pearl Optical', group: '디자인 비교', description: '같은 데이터, 진주광 표면과 가는 숫자', make: () => financeIn('pearl', { background: 'aurora', radius: 28, gap: 24, numberStyle: 'light' }, 'Pearl Optical') },
  { id: 'finance-swiss', label: '재무 · Swiss Editorial', group: '디자인 비교', description: '같은 데이터, 번호 제목과 괘선', make: () => financeIn('swiss', { background: 'white', radius: 0, gap: 16, numberStyle: 'bold' }, 'Swiss Editorial') },
  { id: 'finance-orbital', label: '재무 · Orbital Dark', group: '디자인 비교', description: '같은 데이터, 검은 면과 네온', make: () => financeIn('orbital', { background: 'night', radius: 24, gap: 20, numberStyle: 'light' }, 'Orbital Dark') },
  {
    id: 'progress-designs',
    label: '진행률 디자인 9종',
    group: '디자인 비교',
    description: '같은 데이터(72/100)를 서로 다른 그래픽 구조로',
    make: () =>
      build(
        'progress-designs',
        '진행률 디자인 견본',
        { title: '같은 데이터, 아홉 가지 진행률', period: '72 / 100', subtitle: 'PROGRESS DESIGNS', showDemoBadge: true },
        (
          [
            ['segradial', 'chromatic', 'lime'],
            ['orbit', 'orbital', 'ice'],
            ['track', 'pearl', 'amethyst'],
            ['big', 'swiss', 'coral'],
            ['liquid', 'pearl', 'ice'],
            ['dots', 'chromatic', 'orange'],
            ['semi', 'chromatic', 'yellow'],
            ['steps', 'swiss', 'graphite'],
            ['minimal', 'orbital', 'pink'],
          ] as const
        ).map(([variant, design, color]) => ({ type: 'progress' as const, variant, design, color, title: { segradial: 'Segmented Radial', orbit: 'Orbital Rings', track: 'Capsule Track', big: 'Editorial Type', liquid: 'Liquid Fill', dots: 'Dot Matrix', semi: 'Radial Gauge', steps: 'Modular Blocks', minimal: 'Minimal Line' }[variant], data: { current: 72, target: 100, unitLabel: '' } })),
        { background: 'mist', radius: 26, gap: 20, numberStyle: 'semibold', collection: 'pearl' },
      ),
  },
];
