// 템플릿 = 위젯 구성 + 데이터 + 배치 의사 + 대시보드 스타일의 조합. 같은 엔진·렌더러를 쓴다.
import { SCHEMA_VERSION, type DashboardMeta, type DashboardStyle, type Project, type WidgetInstance, type WidgetType } from '@/shared-types';
import { autoOrder } from '@/layout-engine';
import { DEFAULT_CAPTURE, editLayout } from '@/canvas';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import { DEFAULT_STYLE } from '@/theme-engine';
import { demoProject } from './demo';

type Seed = { type: WidgetType; variant?: string; title?: string; importance?: 1 | 2 | 3; data?: Record<string, unknown>; color?: WidgetInstance['style']['color'] };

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
      style: { ...base.style, ...(s.color ? { color: s.color } : {}) },
      placement: { size: 'auto' },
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

export const TEMPLATES: { id: string; label: string; description: string; make: () => Project }[] = [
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
];
