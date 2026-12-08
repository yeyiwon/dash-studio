// 배치 엔진 비교용 시나리오 (기존 vs 개선). 단위 테스트와 측정 스크립트가 함께 쓴다.
import type { Project, WidgetInstance, WidgetType } from '@/shared-types';
import { getDefinition } from '@/widgets/registry';
import { TEMPLATES } from '@/project-store/templates';

let seq = 0;
export function mk(type: WidgetType, extra: Partial<WidgetInstance> = {}): WidgetInstance {
  const seed = getDefinition(type).create();
  return { id: `b-${++seq}`, type, importance: 2, ...seed, placement: { size: 'auto' }, ...extra } as WidgetInstance;
}

/** 사용자가 추가하는 순서(일부러 의미 순서와 다르게): 표 → KPI → 추세 → 해설 → ... */
export const ADD_POOL: WidgetType[] = ['table', 'kpi', 'area', 'insight', 'kpi', 'donut', 'bar', 'kpi', 'progress', 'line'];

export function countScenario(n: number): WidgetInstance[] {
  seq = 0;
  return ADD_POOL.slice(0, n).map((t, i) => mk(t, { title: `${t} ${i + 1}`, importance: i === 1 ? 3 : 2 } as Partial<WidgetInstance>));
}

export const BUSINESS: { id: string; label: string }[] = [
  { id: 'finance', label: '재무 보고서' },
  { id: 'analytics', label: '마케팅 보고서' },
  { id: 'project', label: '프로젝트 관리' },
  { id: 'personal', label: '개인 업무 공간' },
];

export function template(id: string): Project {
  return TEMPLATES.find((t) => t.id === id)!.make();
}
