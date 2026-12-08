// 템플릿 = 위젯 구성 + 데이터 + 배치 의사 + 대시보드 스타일의 조합. 같은 엔진·렌더러를 쓴다.
import { SCHEMA_VERSION, type CollectionId, type DashboardMeta, type DashboardStyle, type MaterialId, type Project, type WidgetInstance, type WidgetType } from '@/shared-types';
import { autoOrder } from '@/layout-engine';
import { DEFAULT_CAPTURE, editArea, editLayout } from '@/canvas';
import { presetLayout, type PresetId } from '@/layout-engine/presets';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import { DEFAULT_STYLE } from '@/theme-engine';
import { demoProject } from './demo';

export type Seed = { id?: string; unit?: WidgetInstance['style']['currencyUnit']; type: WidgetType; variant?: string; title?: string; importance?: 1 | 2 | 3; data?: Record<string, unknown>; color?: WidgetInstance['style']['color']; design?: CollectionId; material?: MaterialId; size?: 'auto' | 'small' | 'medium' | 'large' | 'wide' | 'tall' };

export function build(id: string, name: string, dashboard: Omit<DashboardMeta, 'themeId'>, seeds: Seed[], style: DashboardStyle = DEFAULT_STYLE, preset?: PresetId): Project {
  const widgets = seeds.map((s, i) => {
    const base = WIDGET_REGISTRY[s.type].create();
    return {
      id: s.id ?? `w-${i + 1}`,
      type: s.type,
      importance: s.importance ?? 2,
      ...base,
      variant: s.variant ?? base.variant,
      title: s.title ?? base.title,
      data: { ...base.data, ...s.data },
      style: { ...base.style, ...(s.unit ? { currencyUnit: s.unit } : {}), ...(s.color ? { color: s.color } : {}), ...(s.design ? { design: s.design } : {}), ...(s.material ? { material: s.material } : {}) },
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
  const auto = { ...p, layout: editLayout(p) };
  if (!preset) return auto;
  // 템플릿마다 정보 구조가 다르다: 맞는 레이아웃 틀이 있으면 그 틀로 시작한다 (편집 시 자유롭게 바뀐다)
  const r = presetLayout(auto.widgets, preset, editArea(auto), auto.layoutMode);
  if (!r.layout || r.layout.overflow.length) return auto;
  const at = new Map(r.layout.items.map((i) => [i.widgetId, i]));
  const ws = auto.widgets.map((w) => ({ ...w, placement: { ...w.placement, span: { w: at.get(w.id)!.w, h: at.get(w.id)!.h } } }) as WidgetInstance);
  return { ...auto, widgets: ws, layout: r.layout, layoutPreset: preset };
}

const months6 = ['6월', '7월', '8월', '9월', '10월', '11월'];
const ser = (vals: number[], labels = months6, mul = 1) => vals.map((v, i) => ({ label: labels[i], value: Math.round(v * mul) }));
const EOK = 100_000_000;

/** 같은 재무 데이터를 컬렉션만 바꿔 보여준다 — 데이터·배치는 동일 */
function financeIn(collection: CollectionId, style: Omit<DashboardStyle, 'collection'>, label: string): Project {
  const base = demoProject();
  const p: Project = { ...base, id: `finance-${collection}`, name: `재무 월간 보고 · ${label}`, dashboard: { ...base.dashboard, style: { ...style, collection } } };
  return { ...p, layout: editLayout(p) };
}

export interface TemplateDef {
  id: string;
  label: string;
  description: string;
  /** 갤러리 분류. 없으면 기본 시작 템플릿 */
  group?: string;
  /** 어떤 업무에 맞는지 (갤러리·랜딩 노출용) */
  audience?: string;
  make: () => Project;
}

export const TEMPLATES: TemplateDef[] = [
  {
    id: 'blank',
    label: '빈 대시보드',
    description: '위젯을 하나씩 직접 골라 시작',
    audience: '자유 구성',
    make: () => build('blank', '새 대시보드', { title: '새 대시보드', period: '', subtitle: '', showDemoBadge: false }, []),
  },
  {
    id: 'finance',
    label: '월간 재무 보고',
    description: '매출·비용·이익 KPI, 월별 추이, 비용 구성, 예산 집행',
    audience: '재무 · 회계',
    make: () => ({ ...demoProject(), dashboard: { ...demoProject().dashboard, style: DEFAULT_STYLE } }),
  },
  {
    id: 'executive',
    label: '경영 실적 요약',
    description: '핵심 세 숫자, 목표 대비 실적, 손익 흐름, 리스크 — 번호 붙은 보고서 구조',
    audience: '경영진 보고',
    make: () =>
      build(
        'executive',
        '경영 실적 요약',
        { title: '11월 경영 실적 요약', period: '2026년 11월', subtitle: '경영지원본부 · 이사회 보고', showDemoBadge: true },
        [
          { type: 'kpi', variant: 'stacked', title: '매출', importance: 3, unit: 'hundredMillion', color: 'graphite', data: { kind: 'currency', value: Math.round(12.8 * EOK), previous: Math.round(12.0 * EOK), series: ser([11.9, 11.5, 12.1, 12.6, 12.0, 12.8], months6, EOK) } },
          { type: 'kpi', variant: 'delta', title: '영업이익', importance: 3, unit: 'hundredMillion', color: 'coral', data: { kind: 'currency', value: Math.round(2.87 * EOK), previous: Math.round(2.39 * EOK), series: ser([2.1, 1.9, 2.3, 2.6, 2.39, 2.87], months6, EOK) } },
          { type: 'kpi', variant: 'target', title: '영업이익률', color: 'graphite', data: { kind: 'percent', value: 22.4, previous: 22, basis: 'target' } },
          { type: 'combo', title: '매출과 이익률', importance: 3, unit: 'hundredMillion', color: 'graphite' },
          { type: 'variance', variant: 'bullet', title: '사업부별 목표 대비', unit: 'hundredMillion', color: 'graphite' },
          { type: 'waterfall', variant: 'slim', title: '손익 흐름', unit: 'hundredMillion', color: 'graphite' },
          { type: 'insight', variant: 'list', title: '이사회 공유 사항', color: 'graphite' },
        ],
        { background: 'white', radius: 2, gap: 18, numberStyle: 'bold', collection: 'swiss' },
        'executive',
      ),
  },
  {
    id: 'sales',
    label: '매출 및 영업 분석',
    description: '이번 달 매출, 담당자 순위, 채널 구성, 제품 비중, 주요 거래처',
    audience: '영업 · 커머스',
    make: () =>
      build(
        'sales',
        '매출 및 영업 분석',
        { title: '12월 영업 현황', period: '2026년 12월 1–2주', subtitle: '영업본부', showDemoBadge: true },
        [
          { type: 'kpi', variant: 'large', title: '이번 달 매출', importance: 3, color: 'lime', unit: 'hundredMillion', data: { kind: 'currency', value: Math.round(6.42 * EOK), previous: Math.round(5.71 * EOK) } },
          { type: 'kpi', variant: 'comparison', title: '신규 계약', color: 'orange', data: { kind: 'count', countSuffix: '건', value: 38, previous: 31 } },
          { type: 'bar', variant: 'ranking', title: '담당자별 매출', importance: 3, color: 'ice', unit: 'million', data: { kind: 'currency', series: [['김서연', 182], ['박준호', 154], ['이하늘', 131], ['정민재', 97], ['최유나', 78]].map(([label, v]) => ({ label: label as string, value: (v as number) * 1_000_000 })) } },
          { type: 'donut', variant: 'segmented', title: '채널 구성', color: 'yellow', unit: 'million', data: { kind: 'currency', segments: [{ label: '직접 영업', value: 312_000_000 }, { label: '파트너', value: 186_000_000 }, { label: '온라인', value: 144_000_000 }] } },
          { type: 'treemap', variant: 'blocks', title: '제품별 매출', color: 'pink', unit: 'million' },
          { type: 'line', variant: 'dual', title: '일별 주문', color: 'ice', data: { kind: 'count', countSuffix: '건', columns: ['월', '화', '수', '목', '금', '토', '일'], rows: [{ label: '이번 주', values: [42, 51, 48, 63, 71, 38, 29] }, { label: '지난 주', values: [39, 44, 47, 52, 60, 35, 31] }] } },
          { type: 'table', variant: 'striped', title: '주요 거래처', color: 'graphite', data: { columns: ['거래처', '이번 달', '전월 대비'], rows: [['한빛물산', '1.24억', '+18%'], ['서해로지스', '0.96억', '+6%'], ['새벽커머스', '0.71억', '−4%'], ['도담테크', '0.58억', '+31%']] } },
        ],
        { background: 'paper', radius: 32, gap: 20, numberStyle: 'bold', collection: 'chromatic' },
        'bento',
      ),
  },
  {
    id: 'analytics',
    label: '마케팅 성과 분석',
    description: '방문·전환 지표, 유입 추이, 채널별 성과, 시간대 패턴, 캠페인 효율',
    audience: '마케팅 · 그로스',
    make: () =>
      build(
        'analytics',
        '마케팅 성과 분석',
        { title: '주간 마케팅 성과', period: '2026년 12월 1주', subtitle: '그로스팀', showDemoBadge: true },
        [
          { type: 'kpi', title: '방문자', importance: 3, color: 'lime', data: { kind: 'count', countSuffix: '명', value: 8026, previous: 6680, series: [5200, 5900, 6100, 6680, 7400, 8026].map((v, i) => ({ label: `${i + 1}주`, value: v })) }, variant: 'sparkline' },
          { type: 'kpi', variant: 'delta', title: '전환율', color: 'ice', data: { kind: 'percent', value: 3.8, previous: 3.4, series: [] } },
          { type: 'area', variant: 'luminous', title: '일별 유입', importance: 3, color: 'lime', data: { kind: 'count', countSuffix: '명', series: [980, 1120, 1060, 1240, 1310, 1190, 1126].map((value, i) => ({ label: ['월', '화', '수', '목', '금', '토', '일'][i], value })) } },
          { type: 'stacked', title: '채널별 유입', color: 'ice' },
          { type: 'heatmap', variant: 'dots', title: '시간대별 전환', color: 'pink' },
          { type: 'bar', variant: 'horizontal', title: '캠페인 ROAS', color: 'orange', data: { kind: 'percent', series: [['검색 광고', 412], ['리타게팅', 356], ['인플루언서', 218], ['디스플레이', 134]].map(([label, value]) => ({ label: label as string, value: value as number })) } },
        ],
        { background: 'night', radius: 24, gap: 20, numberStyle: 'light', collection: 'orbital' },
        'editorial',
      ),
  },
  {
    id: 'project',
    label: '프로젝트 진행 현황',
    description: '전체 진척률, 마일스톤, 워크스트림 상태, 이번 주 할 일, 예산 소진',
    audience: '프로젝트 관리',
    make: () =>
      build(
        'project',
        '프로젝트 진행 현황',
        { title: '리브랜딩 프로젝트', period: '2026년 12월 2주', subtitle: 'PMO 주간 점검', showDemoBadge: true },
        [
          { type: 'progress', variant: 'big', title: '전체 진척률', importance: 3, color: 'coral', data: { current: 68, target: 100, unitLabel: '%' } },
          { type: 'timeline', variant: 'horizontal', title: '마일스톤', importance: 3, color: 'ice' },
          { type: 'status', variant: 'list', title: '워크스트림', color: 'graphite', data: { items: [{ label: '브랜드 가이드', status: 'ok', value: '완료', note: '11.29 승인' }, { label: '웹사이트', status: 'warn', value: '72%', note: 'QA 3일 지연' }, { label: '패키지', status: 'ok', value: '85%', note: '인쇄소 확정' }, { label: '캠페인', status: 'risk', value: '40%', note: '촬영 일정 미확정' }] } },
          { type: 'checklist', variant: 'list', title: '이번 주 할 일', color: 'yellow', data: { items: [{ text: '웹 QA 이슈 12건 해결', done: true }, { text: '패키지 최종 색 교정', done: true }, { text: '캠페인 촬영 장소 확정', done: false }, { text: '임원 리뷰 자료 준비', done: false }] } },
          { type: 'gauge', variant: 'blocks', title: '예산 소진', color: 'coral', data: { percent: 61, caption: '총 4.8억 중' } },
          { type: 'bar', variant: 'highlight', title: '주간 처리 이슈', color: 'ice', data: { kind: 'count', countSuffix: '건', series: [18, 24, 21, 30, 27, 34].map((v, i) => ({ label: `${i + 1}주`, value: v })) } },
        ],
        { background: 'paper', radius: 4, gap: 26, numberStyle: 'bold', collection: 'modern' },
      ),
  },
  {
    id: 'personal',
    label: '개인 업무 관리',
    description: '시계 · 일정 · 할 일 · 로드맵 · 이번 주 문장',
    audience: '개인 생산성',
    make: () =>
      build(
        'personal',
        '나의 업무 공간',
        { title: '오늘의 작업 공간', period: '2026년 12월', subtitle: '개인 대시보드', showDemoBadge: true },
        [
          { type: 'clock', variant: 'analog', title: '서울', color: 'teal' },
          { type: 'clock', title: '뉴욕', data: { timeZone: 'America/New_York' }, color: 'orange' },
          { type: 'calendar', color: 'coral' },
          { type: 'checklist', importance: 3, color: 'teal' },
          { type: 'timeline', color: 'yellow' },
          { type: 'text', variant: 'quote', title: '이번 주 문장', data: { text: '작게 시작해서 끝까지 해낸다', note: '나의 원칙' }, color: 'coral' },
        ],
        { background: 'sand', radius: 30, gap: 22, numberStyle: 'regular', collection: 'organic' },
      ),
  },
  {
    id: 'learning',
    label: '학습 및 목표 관리',
    description: '주간 학습 시간, 공부 잔디, 과목별 시간, 목표 체크, 시험 일정',
    audience: '학습 · 자기계발',
    make: () =>
      build(
        'learning',
        '학습 및 목표 관리',
        { title: 'AWS 자격증 준비', period: '2026년 12월', subtitle: '나의 학습 보드', showDemoBadge: true },
        [
          { type: 'progress', variant: 'segradial', title: '이번 주 학습', importance: 3, color: 'amethyst', data: { current: 11.5, target: 15, unitLabel: '시간' } },
          { type: 'heatmap', variant: 'cells', title: '공부 기록', importance: 3, color: 'teal', data: { kind: 'count', countSuffix: '시간', columns: ['월', '화', '수', '목', '금', '토', '일'], rows: [{ label: '1주', values: [1, 2, 0, 1.5, 2, 3, 1] }, { label: '2주', values: [2, 1.5, 2, 0, 1, 3.5, 2] }, { label: '3주', values: [1.5, 2, 2.5, 2, 0, 4, 1] }, { label: '4주', values: [2, 2.5, 1, 2, 1.5, 2.5, 0] }] } },
          { type: 'bar', variant: 'dotbar', title: '영역별 시간', color: 'ice', data: { kind: 'count', countSuffix: '시간', series: [['네트워크', 14], ['보안', 11], ['컴퓨팅', 9], ['스토리지', 6], ['비용', 4]].map(([label, value]) => ({ label: label as string, value: value as number })) } },
          { type: 'checklist', variant: 'cards', title: '이번 달 목표', color: 'amethyst', data: { items: [{ text: 'VPC 실습 3회', done: true }, { text: '모의고사 2회 80점 이상', done: false }, { text: 'IAM 정책 정리 노트', done: true }, { text: '오답 노트 복습', done: false }] } },
          { type: 'calendar', variant: 'agenda', title: '시험 일정', color: 'teal', data: { year: 2026, month: 12, events: [{ label: '모의고사 1', value: 7 }, { label: '스터디 발표', value: 14 }, { label: '모의고사 2', value: 21 }, { label: '본 시험', value: 28 }] } },
          { type: 'text', variant: 'headline', title: '이번 달 목표', color: 'amethyst', data: { text: '하루 2시간, 끝까지.', note: '12월 28일 시험' } },
        ],
        { background: 'aurora', radius: 28, gap: 24, numberStyle: 'light', collection: 'pearl' },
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
  {
    id: 'chart-designs',
    label: '곡선·막대 그래프 견본',
    group: '디자인 비교',
    description: '같은 월별 매출 데이터를 8가지 그래픽 구조로',
    make: () => {
      const months = ['6월', '7월', '8월', '9월', '10월', '11월'];
      const vals = [1_190_000_000, 1_150_000_000, 1_210_000_000, 1_260_000_000, 1_200_000_000, 1_280_000_000];
      const series = months.map((label, i) => ({ label, value: vals[i] }));
      const prev = [1_050_000_000, 1_080_000_000, 1_100_000_000, 1_120_000_000, 1_150_000_000, 1_170_000_000];
      const matrix = { columns: months, rows: [{ label: '올해', values: vals }, { label: '작년', values: prev }] };
      const S = (type: 'area' | 'bar' | 'line', variant: string, title: string, design: CollectionId, color: WidgetInstance['style']['color'], data: Record<string, unknown>) => ({ type, variant, title, design, color, unit: 'hundredMillion' as const, data: { kind: 'currency', ...data } });
      return build(
        'chart-designs',
        '그래프 디자인 견본',
        { title: '같은 데이터, 여덟 가지 그래프', period: '월별 매출 · 2026', subtitle: 'CHART DESIGNS', showDemoBadge: true },
        [
          S('area', 'luminous', 'Luminous Spline', 'orbital', 'lime', { series }),
          S('line', 'dual', 'Dual Comparison', 'pearl', 'ice', matrix),
          S('area', 'precision', 'Precision Line', 'swiss', 'graphite', { series }),
          S('line', 'layered', 'Layered Area', 'pearl', 'amethyst', matrix),
          S('bar', 'highlight', 'Floating Highlight', 'chromatic', 'orange', { series }),
          S('bar', 'dotbar', 'Dot Bar', 'pearl', 'teal', { series }),
          S('bar', 'ranking', 'Ranking', 'swiss', 'ice', { series }),
          S('area', 'spark', 'Minimal Sparkline', 'chromatic', 'yellow', { series }),
        ],
        { background: 'mist', radius: 26, gap: 20, numberStyle: 'semibold', collection: 'pearl' },
      );
    },
  },
  {
    id: 'report-designs',
    label: '원형·지표·보고 위젯 견본',
    group: '디자인 비교',
    description: '정밀 링 · 와플 · 방사 막대 · 목표 지표 · 워터폴 · 트리맵 · 콤보 · 상태',
    make: () =>
      build(
        'report-designs',
        '보고 위젯 견본',
        { title: '보고 위젯 디자인', period: '2026년 11월', subtitle: 'REPORT WIDGETS', showDemoBadge: true },
        [
          { type: 'kpi', variant: 'target', title: 'Target Metric · 매출', design: 'pearl', color: 'ice', data: { basis: 'target', value: 1_280_000_000, previous: 1_200_000_000 }, unit: 'hundredMillion' },
          { type: 'kpi', variant: 'stacked', title: 'Stacked Metric · 비용', design: 'swiss', color: 'graphite', data: { value: 920_000_000, previous: 960_000_000, polarity: 'down-good' }, unit: 'hundredMillion' },
          { type: 'gauge', variant: 'precision', title: 'Precision Radial', design: 'chromatic', color: 'yellow', data: { percent: 88, caption: '예산 사용률' } },
          { type: 'progress', variant: 'waffle', title: 'Waffle Progress', design: 'pearl', color: 'amethyst', data: { current: 78, target: 100, unitLabel: '%' } },
          { type: 'waterfall', title: 'Waterfall', design: 'pearl', color: 'ice' },
          { type: 'combo', title: 'Combo Chart', design: 'pearl', color: 'teal' },
          { type: 'treemap', title: 'Treemap', design: 'pearl' },
          { type: 'donut', variant: 'radial', title: 'Radial Bars', design: 'orbital', color: 'lime' },
          { type: 'status', title: 'Status Summary', design: 'swiss', color: 'graphite' },
        ],
        { background: 'mist', radius: 24, gap: 18, numberStyle: 'semibold', collection: 'pearl' },
      ),
  },
];
