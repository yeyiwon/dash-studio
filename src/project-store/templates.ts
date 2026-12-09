// 템플릿 = 위젯 구성 + 데이터 + 배치 의사 + 대시보드 스타일의 조합. 같은 엔진·렌더러를 쓴다.
import { SCHEMA_VERSION, type CollectionId, type DashboardMeta, type DashboardStyle, type MaterialId, type Project, type WidgetInstance, type WidgetType } from '@/shared-types';
import { autoOrder } from '@/layout-engine';
import { DEFAULT_CAPTURE, editArea, editLayout } from '@/canvas';
import { presetLayout, type PresetId } from '@/layout-engine/presets';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import { DEFAULT_STYLE, DESIGN_PRESETS } from '@/theme-engine';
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
    make: () => corporateDemo(),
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
  // ── 업무 보고 프리셋: 범용 위젯으로 구성. 위젯을 지우거나 더하고 디자인을 바꿀 수 있다 (숫자는 예시) ──
  {
    id: 'fin-kpi',
    label: 'Financial KPI Dashboard',
    group: '업무 보고',
    audience: '재무 · 경영',
    description: '핵심 재무 KPI 묶음, 매출·이익률 추이, 유동·부채비율 게이지, 비용 구성',
    make: () =>
      build(
        'fin-kpi',
        'Financial KPI Dashboard',
        { title: '재무 핵심 지표', period: '2026년 11월', subtitle: '재무팀 월간', showDemoBadge: true },
        [
          { type: 'kpigroup', variant: 'tiles', title: '핵심 재무 지표', importance: 3, unit: 'hundredMillion', color: 'ice', data: { items: [
            { label: '매출', icon: 'revenue', kind: 'currency', value: Math.round(12.8 * EOK), previous: Math.round(12.0 * EOK), yoy: Math.round(10.9 * EOK), polarity: 'up-good' },
            { label: '영업이익', icon: 'profit', kind: 'currency', value: Math.round(2.87 * EOK), previous: Math.round(2.39 * EOK), yoy: Math.round(2.51 * EOK), polarity: 'up-good' },
            { label: '순이익', icon: 'margin', kind: 'currency', value: Math.round(2.12 * EOK), previous: Math.round(1.84 * EOK), yoy: Math.round(1.97 * EOK), polarity: 'up-good' },
            { label: '현금성 자산', icon: 'cash', kind: 'currency', value: Math.round(42.6 * EOK), previous: Math.round(40.1 * EOK), yoy: Math.round(35.2 * EOK), polarity: 'up-good' },
          ] } },
          { type: 'combo', title: '매출과 영업이익률', importance: 3, unit: 'hundredMillion', color: 'ice' },
          { type: 'gauge', variant: 'ratio', title: '유동비율', color: 'ice', data: { percent: 168, caption: '유동자산 ÷ 유동부채', min: 0, max: 250, warnAt: 100, goodAt: 150, direction: 'up', unitLabel: '%' } },
          { type: 'gauge', variant: 'ratio', title: '부채비율', color: 'ice', data: { percent: 84, caption: '부채 ÷ 자기자본', min: 0, max: 250, warnAt: 100, goodAt: 200, direction: 'down', unitLabel: '%' } },
          { type: 'donut', variant: 'ring', title: '비용 구성', unit: 'million', color: 'ice', data: { kind: 'currency', segments: [{ label: '인건비', value: 412_000_000 }, { label: '마케팅', value: 186_000_000 }, { label: '운영비', value: 154_000_000 }, { label: 'IT·인프라', value: 98_000_000 }, { label: '기타', value: 74_000_000 }] } },
          { type: 'kpi', variant: 'ring', title: '연간 매출 목표', unit: 'hundredMillion', color: 'teal', data: { kind: 'currency', value: Math.round(128.4 * EOK), previous: null, target: Math.round(150 * EOK), series: [] } },
        ],
        DEFAULT_STYLE,
      ),
  },
  {
    id: 'fin-tracking',
    label: 'Financial Performance Tracking',
    group: '업무 보고',
    audience: '재무 · FP&A',
    description: '매출·비용·이익 다중 추이(목표선), 분기 계획 대비, 사업부 Bullet, 전년 대비 KPI',
    make: () =>
      build(
        'fin-tracking',
        'Financial Performance Tracking',
        { title: '재무 성과 추적', period: '2026년 1–11월', subtitle: 'FP&A', showDemoBadge: true },
        [
          { type: 'kpi', variant: 'icon', title: '누적 매출', unit: 'hundredMillion', color: 'ice', data: { kind: 'currency', icon: 'revenue', value: Math.round(128.4 * EOK), previous: Math.round(115.6 * EOK), yoy: Math.round(109.8 * EOK), basis: 'prev', series: [] } },
          { type: 'kpi', variant: 'icon', title: '누적 영업이익', unit: 'hundredMillion', color: 'teal', data: { kind: 'currency', icon: 'profit', value: Math.round(27.1 * EOK), previous: Math.round(24.0 * EOK), yoy: Math.round(22.8 * EOK), basis: 'prev', series: [] } },
          { type: 'line', variant: 'smooth', title: '월별 매출·비용·이익', importance: 3, unit: 'hundredMillion', color: 'ice', data: { kind: 'currency', columns: ['6월', '7월', '8월', '9월', '10월', '11월'], rows: [
            { label: '매출', values: [11.9, 11.5, 12.1, 12.6, 12.0, 12.8].map((v) => Math.round(v * EOK)) },
            { label: '비용', values: [9.05, 9.32, 9.48, 9.7, 9.61, 9.24].map((v) => Math.round(v * EOK)) },
            { label: '영업이익', values: [2.85, 2.18, 2.62, 2.9, 2.39, 3.56].map((v) => Math.round(v * EOK)) },
          ] } },
          { type: 'stacked', variant: 'grouped', title: '분기별 계획 대비 실적', unit: 'hundredMillion', color: 'ice', data: { kind: 'currency', columns: ['1분기', '2분기', '3분기', '4분기(1–11월)'], rows: [{ label: '계획', values: [32, 34, 36, 25].map((v) => v * EOK) }, { label: '실적', values: [31.4, 35.1, 36.2, 24.8].map((v) => Math.round(v * EOK)) }] } },
          { type: 'variance', variant: 'bullet', title: '사업부별 목표 대비', unit: 'hundredMillion', color: 'ice' },
        ],
        { ...DEFAULT_STYLE, density: 'compact', gap: 14 },
      ),
  },
  {
    id: 'budget-actual',
    label: 'Budget vs Actual',
    group: '업무 보고',
    audience: '재무 · 예산 관리',
    description: '부서별 예산 대비 소계·합계 표, 편차 버블, 집행률, 조치 사항',
    make: () =>
      build(
        'budget-actual',
        'Budget vs Actual',
        { title: '예산 대비 실적', period: '2026년 11월 누계', subtitle: '경영지원본부', showDemoBadge: true },
        [
          { type: 'fintable', variant: 'grouped', title: '부서별 비용 예산 대비', importance: 3, unit: 'million', color: 'graphite', data: { kind: 'currency', planLabel: '예산', polarity: 'down-good', total: true, totalLabel: '전사 합계', rows: [
            { label: '영업본부', level: 0, actual: null, plan: null },
            { label: '국내영업', level: 1, actual: 248_000_000, plan: 240_000_000, prior: 221_000_000 },
            { label: '해외영업', level: 1, actual: 164_000_000, plan: 160_000_000, prior: 150_000_000 },
            { label: '마케팅본부', level: 0, actual: null, plan: null },
            { label: '퍼포먼스', level: 1, actual: 158_000_000, plan: 130_000_000, prior: 118_000_000 },
            { label: '브랜드', level: 1, actual: 80_000_000, plan: 70_000_000, prior: 66_000_000 },
            { label: '기술본부', level: 0, actual: null, plan: null },
            { label: '개발', level: 1, actual: 512_000_000, plan: 540_000_000, prior: 470_000_000 },
          ] } },
          { type: 'bubble', variant: 'quadrant', title: '예산 편차 지도', unit: 'million', color: 'ice', data: { kind: 'currency', planLabel: '예산', polarity: 'down-good', items: [
            { label: '국내영업', actual: 248_000_000, plan: 240_000_000 },
            { label: '해외영업', actual: 164_000_000, plan: 160_000_000 },
            { label: '퍼포먼스', actual: 158_000_000, plan: 130_000_000 },
            { label: '브랜드', actual: 80_000_000, plan: 70_000_000 },
            { label: '개발', actual: 512_000_000, plan: 540_000_000 },
          ] } },
          { type: 'kpi', variant: 'ring', title: '연간 예산 집행률', unit: 'hundredMillion', color: 'coral', data: { kind: 'currency', value: 1_162_000_000, previous: null, target: 1_400_000_000, polarity: 'down-good', series: [] } },
          { type: 'insight', variant: 'list', title: '조치 사항', color: 'graphite', data: { items: [
            { level: 'risk', text: '퍼포먼스 마케팅이 예산을 21.5% 초과했습니다. 12월 집행을 동결합니다.' },
            { level: 'warn', text: '브랜드 예산이 14.3% 초과 — 연말 캠페인 범위 재검토가 필요합니다.' },
            { level: 'good', text: '개발 본부는 예산의 94.8% 집행으로 범위 안입니다.' },
          ] } },
        ],
        DEFAULT_STYLE,
      ),
  },
  {
    id: 'cashflow',
    label: 'Cash Flow & Liquidity',
    group: '업무 보고',
    audience: '재무 · 자금',
    description: '현금흐름 다리, 월말 잔고와 최소 유지 현금선, 유동·당좌비율, 운전자본',
    make: () =>
      build(
        'cashflow',
        'Cash Flow & Liquidity',
        { title: '현금흐름과 유동성', period: '2026년 11월', subtitle: '자금팀', showDemoBadge: true },
        [
          { type: 'waterfall', variant: 'classic', title: '11월 현금흐름', importance: 3, unit: 'hundredMillion', color: 'ice', data: { kind: 'currency', polarity: 'up-good', items: [
            { label: '기초 현금', value: Math.round(40.1 * EOK) },
            { label: '영업활동', value: Math.round(4.6 * EOK) },
            { label: '투자활동', value: Math.round(-1.8 * EOK) },
            { label: '재무활동', value: Math.round(-0.3 * EOK) },
            { label: '기말 현금', value: 0, total: true },
          ] } },
          { type: 'area', variant: 'smooth', title: '월말 현금 잔고', unit: 'hundredMillion', color: 'teal', data: { kind: 'currency', series: [33.8, 35.2, 36.9, 38.4, 40.1, 42.6].map((v, i) => ({ label: months6[i], value: Math.round(v * EOK) })) } },
          { type: 'gauge', variant: 'ratio', title: '유동비율', color: 'ice', data: { percent: 168, caption: '유동자산 ÷ 유동부채', min: 0, max: 250, warnAt: 100, goodAt: 150, direction: 'up', unitLabel: '%' } },
          { type: 'gauge', variant: 'ratio', title: '당좌비율', color: 'ice', data: { percent: 112, caption: '당좌자산 ÷ 유동부채', min: 0, max: 200, warnAt: 80, goodAt: 100, direction: 'up', unitLabel: '%' } },
          { type: 'kpigroup', variant: 'list', title: '운전자본', unit: 'hundredMillion', color: 'ice', data: { items: [
            { label: '매출채권', icon: 'order', kind: 'currency', value: Math.round(18.4 * EOK), previous: Math.round(17.2 * EOK), yoy: Math.round(15.1 * EOK), polarity: 'down-good' },
            { label: '재고자산', icon: 'stock', kind: 'currency', value: Math.round(9.6 * EOK), previous: Math.round(10.2 * EOK), yoy: Math.round(9.9 * EOK), polarity: 'down-good' },
            { label: '매입채무', icon: 'cost', kind: 'currency', value: Math.round(11.3 * EOK), previous: Math.round(10.8 * EOK), yoy: Math.round(10.1 * EOK), polarity: 'up-good' },
          ] } },
        ],
        DEFAULT_STYLE,
      ),
  },
  {
    id: 'pnl',
    label: 'Profit & Loss Summary',
    group: '업무 보고',
    audience: '재무 · 회계',
    description: '손익 계층표(소계·영업이익), 손익 다리, 이익률 KPI, 매출·이익률 복합 그래프',
    make: () =>
      build(
        'pnl',
        'Profit & Loss Summary',
        { title: '손익 요약', period: '2026년 11월', subtitle: '회계팀', showDemoBadge: true },
        [
          { type: 'fintable', variant: 'grouped', title: '손익계산서 요약', importance: 3, unit: 'hundredMillion', color: 'graphite', data: { kind: 'currency', planLabel: '계획', polarity: 'up-good', total: true, totalLabel: '영업이익', rows: [
            { label: '매출', level: 0, actual: null, plan: null },
            { label: '제품 매출', level: 1, actual: Math.round(9.2 * EOK), plan: Math.round(8.8 * EOK), prior: Math.round(8.1 * EOK) },
            { label: '서비스 매출', level: 1, actual: Math.round(3.6 * EOK), plan: Math.round(3.7 * EOK), prior: Math.round(3.2 * EOK) },
            { label: '매출원가', level: 0, actual: null, plan: null },
            { label: '원재료', level: 1, actual: Math.round(-3.8 * EOK), plan: Math.round(-3.7 * EOK), prior: Math.round(-3.5 * EOK) },
            { label: '생산 인건비', level: 1, actual: Math.round(-1.6 * EOK), plan: Math.round(-1.6 * EOK), prior: Math.round(-1.5 * EOK) },
            { label: '판매관리비', level: 0, actual: null, plan: null },
            { label: '급여', level: 1, actual: Math.round(-2.5 * EOK), plan: Math.round(-2.4 * EOK), prior: Math.round(-2.3 * EOK) },
            { label: '마케팅', level: 1, actual: Math.round(-1.03 * EOK), plan: Math.round(-1.1 * EOK), prior: Math.round(-0.9 * EOK) },
          ] } },
          { type: 'waterfall', variant: 'classic', title: '손익 흐름', unit: 'hundredMillion', color: 'ice', data: { kind: 'currency', polarity: 'up-good', items: [
            { label: '매출', value: Math.round(12.8 * EOK) },
            { label: '매출원가', value: Math.round(-5.4 * EOK) },
            { label: '매출총이익', value: 0, total: true },
            { label: '판관비', value: Math.round(-3.53 * EOK) },
            { label: '영업이익', value: 0, total: true },
          ] } },
          { type: 'kpigroup', variant: 'strip', title: '이익률', color: 'ice', data: { items: [
            { label: '매출총이익률', icon: 'margin', kind: 'percent', value: 57.8, previous: 56.4, yoy: 55.9, polarity: 'up-good' },
            { label: '영업이익률', icon: 'percent', kind: 'percent', value: 30.2, previous: 26.5, yoy: 27.1, polarity: 'up-good' },
          ] } },
          { type: 'combo', title: '매출과 영업이익률', unit: 'hundredMillion', color: 'ice' },
        ],
        DEFAULT_STYLE,
      ),
  },
  {
    id: 'exec-monthly',
    label: 'Executive Monthly Report',
    group: '업무 보고',
    audience: '경영진 보고',
    description: '번호 붙은 보고서 구조: KPI 띠, 실적 추이, 목표 대비, 손익 표, 주요 사항, 운영 현황',
    make: () =>
      build(
        'exec-monthly',
        'Executive Monthly Report',
        { title: '11월 월간 경영 보고', period: '2026년 11월', subtitle: '경영기획실 · 임원 회의', showDemoBadge: true },
        [
          { type: 'kpigroup', variant: 'strip', title: '이번 달 핵심 숫자', importance: 3, unit: 'hundredMillion', color: 'graphite' },
          { type: 'combo', title: '매출과 이익률 추이', importance: 3, unit: 'hundredMillion', color: 'graphite' },
          { type: 'variance', variant: 'bullet', title: '사업부 목표 대비', unit: 'hundredMillion', color: 'graphite' },
          { type: 'fintable', variant: 'flat', title: '손익 요약', unit: 'hundredMillion', color: 'graphite' },
          { type: 'insight', variant: 'list', title: '주요 사항', color: 'graphite' },
          { type: 'status', variant: 'list', title: '운영 현황', color: 'graphite' },
        ],
        { background: 'white', radius: 2, gap: 16, numberStyle: 'bold', collection: 'swiss', material: 'matte', density: 'presentation' },
      ),
  },
  // ── 활용 사례: 업무 밖에서도 같은 위젯으로 만드는 결과물 (모든 숫자는 가상 예시) ──
  {
    id: 'spending',
    label: '개인 소비 기록',
    group: '활용 사례',
    description: '이번 달 지출, 카테고리 구성, 일별 소비, 예산 대비',
    audience: '가계부',
    make: () =>
      build(
        'spending',
        '12월 소비 기록',
        { title: '12월 소비 기록', period: '2026년 12월 1–9일', subtitle: '나의 가계부', showDemoBadge: true },
        [
          { type: 'kpi', variant: 'large', title: '이번 달 지출', importance: 3, color: 'orange', unit: 'won', data: { kind: 'currency', value: 864_000, previous: 1_012_000, polarity: 'down-good' } },
          { type: 'gauge', title: '한 달 예산 사용', color: 'orange', data: { percent: 54, caption: '예산 160만 원 중 86.4만 원' } },
          { type: 'donut', variant: 'ring', title: '어디에 썼나', unit: 'won', color: 'orange', data: { kind: 'currency', segments: [{ label: '식비', value: 312_000 }, { label: '카페', value: 98_000 }, { label: '교통', value: 74_000 }, { label: '쇼핑', value: 226_000 }, { label: '구독', value: 46_000 }, { label: '기타', value: 108_000 }] } },
          { type: 'bar', title: '요일별 지출', unit: 'won', color: 'orange', data: { kind: 'currency', series: ser([42, 18, 65, 23, 88, 134, 71], ['월', '화', '수', '목', '금', '토', '일'], 1000) } },
          { type: 'checklist', title: '이번 달 줄이기', color: 'yellow', data: { items: [{ text: '배달 주 2회 이하', done: true }, { text: '안 쓰는 구독 해지', done: true }, { text: '카페는 텀블러로', done: false }] } },
        ],
        { background: 'sand', radius: 26, gap: 20, numberStyle: 'bold', collection: 'organic' },
      ),
  },
  {
    id: 'life-year',
    label: '연간 라이프 리포트',
    group: '활용 사례',
    description: '한 해의 운동, 독서, 여행, 기록한 날 — 연말 회고용',
    audience: '연말 회고',
    make: () =>
      build(
        'life-year',
        '2026 라이프 리포트',
        { title: '나의 2026년', period: '2026.01 – 2026.12', subtitle: '연간 라이프 리포트', showDemoBadge: true },
        [
          { type: 'kpi', variant: 'large', title: '달린 거리', importance: 3, color: 'lime', data: { kind: 'count', countSuffix: 'km', value: 612, previous: 438 } },
          { type: 'progress', variant: 'big', title: '책 24권 읽기', color: 'lime', data: { current: 19, target: 24, unitLabel: '권' } },
          { type: 'heatmap', title: '기록한 날', color: 'lime', data: { kind: 'count', countSuffix: '회', columns: ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'], rows: [{ label: '운동', values: [8, 10, 12, 14, 15, 13, 9, 11, 16, 17, 14, 6] }, { label: '독서', values: [3, 2, 4, 2, 1, 2, 3, 2, 1, 2, 1, 1] }, { label: '일기', values: [20, 18, 22, 25, 19, 17, 14, 21, 24, 26, 22, 8] }] } },
          { type: 'bar', variant: 'ranking', title: '많이 간 도시', color: 'lime', data: { kind: 'count', countSuffix: '일', series: [{ label: '부산', value: 9 }, { label: '제주', value: 7 }, { label: '도쿄', value: 5 }, { label: '강릉', value: 3 }] } },
          { type: 'text', variant: 'headline', title: '올해의 한 줄', color: 'lime', data: { text: '조금 느려도, 매주 나갔다.', note: '2026년을 돌아보며' } },
        ],
        { background: 'night', radius: 24, gap: 20, numberStyle: 'light', collection: 'orbital' },
      ),
  },
  {
    id: 'game-log',
    label: '게임 플레이 기록',
    group: '활용 사례',
    description: '시즌 티어, 승률, 캐릭터별 판수, 주간 플레이 시간',
    audience: '게임 기록',
    make: () =>
      build(
        'game-log',
        '시즌 플레이 기록',
        { title: '시즌 3 플레이 기록', period: '2026.10.01 – 12.09', subtitle: '랭크 게임', showDemoBadge: true },
        [
          { type: 'kpi', variant: 'large', title: '승률', importance: 3, color: 'pink', data: { kind: 'percent', value: 56.4, previous: 51.2 } },
          { type: 'progress', variant: 'steps', title: '다음 티어까지', color: 'pink', data: { current: 72, target: 100, unitLabel: '점' } },
          { type: 'bar', variant: 'ranking', title: '캐릭터별 판수', color: 'ice', data: { kind: 'count', countSuffix: '판', series: [{ label: '아리아', value: 84 }, { label: '카이', value: 61 }, { label: '루나', value: 37 }, { label: '진', value: 22 }] } },
          { type: 'area', title: '주간 플레이 시간', color: 'pink', data: { kind: 'count', countSuffix: '시간', series: ser([6, 9, 7, 12, 10, 8, 11, 9, 13, 7], ['1주', '2주', '3주', '4주', '5주', '6주', '7주', '8주', '9주', '10주']) } },
          { type: 'donut', title: '경기 결과', color: 'pink', data: { kind: 'count', countSuffix: '판', segments: [{ label: '승', value: 115 }, { label: '패', value: 89 }] } },
        ],
        { background: 'night', radius: 22, gap: 18, numberStyle: 'semibold', collection: 'orbital' },
      ),
  },
  {
    id: 'creator',
    label: '크리에이터 성과',
    group: '활용 사례',
    description: '구독자, 조회수 추이, 콘텐츠별 반응, 다음 업로드 일정',
    audience: '크리에이터',
    make: () =>
      build(
        'creator',
        '채널 월간 성과',
        { title: '11월 채널 성과', period: '2026년 11월', subtitle: '영상 · 쇼츠', showDemoBadge: true },
        [
          { type: 'kpi', variant: 'sparkline', title: '구독자', importance: 3, color: 'coral', data: { kind: 'count', countSuffix: '명', value: 18_420, previous: 16_980, series: ser([12.1, 13.4, 14.2, 15.6, 16.98, 18.42], months6, 1000) } },
          { type: 'kpi', variant: 'delta', title: '평균 시청 시간', color: 'ice', data: { kind: 'count', countSuffix: '초', value: 214, previous: 188 } },
          { type: 'area', variant: 'smooth', title: '일별 조회수', importance: 3, color: 'coral', data: { kind: 'count', countSuffix: '회', series: ser([3.1, 2.8, 4.6, 9.8, 7.2, 5.4, 4.9, 6.1, 12.4, 8.8, 6.3, 5.7], ['1일', '3일', '6일', '8일', '11일', '13일', '16일', '18일', '21일', '23일', '26일', '28일'], 1000) } },
          { type: 'bar', variant: 'ranking', title: '반응 좋은 콘텐츠', color: 'coral', data: { kind: 'count', countSuffix: '회', series: [{ label: '책상 정리 루틴', value: 48_200 }, { label: '겨울 셋업 투어', value: 31_500 }, { label: '키보드 비교', value: 22_900 }, { label: '하루 브이로그', value: 15_100 }] } },
          { type: 'calendar', title: '12월 업로드', color: 'coral', data: { year: 2026, month: 12, events: [{ label: '쇼츠', value: 3 }, { label: '본편', value: 7 }, { label: '쇼츠', value: 12 }, { label: '본편', value: 18 }, { label: '연말 결산', value: 28 }] } },
        ],
        { background: 'white', radius: 4, gap: 18, numberStyle: 'bold', collection: 'swiss' },
      ),
  },
  {
    id: 'habits',
    label: '목표와 습관 기록',
    group: '활용 사례',
    description: '이번 달 습관 달성, 연간 목표 진척, 할 일, 다짐',
    audience: '자기 관리',
    make: () =>
      build(
        'habits',
        '목표와 습관',
        { title: '12월 목표와 습관', period: '2026년 12월', subtitle: '나의 기록', showDemoBadge: true },
        [
          { type: 'progress', variant: 'big', title: '연간 목표', importance: 3, color: 'teal', data: { current: 83, target: 100, unitLabel: '%' } },
          { type: 'heatmap', variant: 'dots', title: '습관 체크', color: 'teal', data: { kind: 'count', countSuffix: '회', columns: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], rows: [{ label: '물 2L', values: [1, 1, 1, 0, 1, 1, 1, 1, 0] }, { label: '스트레칭', values: [1, 0, 1, 1, 1, 0, 1, 1, 1] }, { label: '영어 20분', values: [1, 1, 0, 1, 0, 1, 1, 0, 1] }, { label: '11시 취침', values: [0, 1, 1, 1, 0, 0, 1, 1, 1] }] } },
          { type: 'kpi', title: '연속 기록', color: 'teal', data: { kind: 'count', countSuffix: '일', value: 26, previous: 19 } },
          { type: 'checklist', title: '이번 주 할 일', color: 'teal', data: { items: [{ text: '헬스 3회', done: true }, { text: '책 50쪽', done: true }, { text: '자격증 모의고사', done: false }, { text: '방 정리', done: false }] } },
          { type: 'text', variant: 'quote', title: '이번 달 다짐', color: 'yellow', data: { text: '완벽하게 말고, 매일 조금씩.', note: '12월의 나에게' } },
        ],
        { background: 'paper', radius: 30, gap: 22, numberStyle: 'regular', collection: 'organic' },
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
    id: 'material-designs',
    label: '재질 비교',
    group: '디자인 비교',
    description: '같은 데이터·같은 그래프에 재질만 다르게 — Flat부터 Liquid Glass까지',
    make: () =>
      build(
        'material-designs',
        '재질 비교',
        { title: '재질 비교', period: '같은 데이터 · 같은 그래프', subtitle: 'MATERIAL STUDIO', showDemoBadge: true },
        (['flat', 'matte', 'soft-depth', 'paper', 'frosted', 'liquid', 'pearl-iris', 'smoked'] as const).map((m) => ({
          type: 'kpi' as const,
          variant: 'sparkline',
          title: { flat: 'Flat', matte: 'Solid Matte', 'soft-depth': 'Soft Depth', paper: 'Editorial Paper', frosted: 'Frosted Glass', liquid: 'Liquid Glass', 'pearl-iris': 'Iridescent Pearl', smoked: 'Smoked Glass' }[m],
          design: 'corporate' as const,
          material: m,
          color: 'ice' as const,
          unit: 'hundredMillion' as const,
          data: { kind: 'currency', value: 1_280_000_000, previous: 1_200_000_000, series: [1.19, 1.15, 1.21, 1.26, 1.2, 1.28].map((v, i) => ({ label: `${6 + i}월`, value: Math.round(v * 1e9) })) },
        })),
        { background: 'aurora', radius: 26, gap: 26, numberStyle: 'semibold', collection: 'corporate' },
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

/** 기본 데모(재무 월간 보고)를 신규 기본 디자인으로. 스타일(간격)이 바뀌므로 배치를 다시 계산한다 */
export function corporateDemo(): Project {
  const d = demoProject();
  const p: Project = { ...d, dashboard: { ...d.dashboard, style: DEFAULT_STYLE } };
  return { ...p, layout: editLayout(p) };
}

/** 빈 캔버스를 목적별 디자인으로 시작 (고르지 않으면 Corporate Modern) */
export function blankWith(presetId: string): Project {
  const preset = DESIGN_PRESETS.find((p) => p.id === presetId) ?? DESIGN_PRESETS[0];
  return build('blank', '새 대시보드', { title: '새 대시보드', period: '', subtitle: '', showDemoBadge: false }, [], preset.style);
}
