'use client';
import { useMemo } from 'react';
import { useProjectStore } from '@/project-store/store';
import type { WidgetType } from '@/shared-types';
import { WIDGET_ORDER } from '@/widgets/registry';

/**
 * 위젯 종류별 추가 가능 여부. 배치·위젯 구성·캔버스 설정이 바뀔 때만 다시 계산한다
 * (데이터 입력 중에는 계산하지 않는다).
 */
export function useCapacity(): { can: Record<WidgetType, boolean>; any: boolean } {
  const project = useProjectStore((s) => s.project);
  const key = JSON.stringify([project.layout.items, project.layoutMode, project.dashboard.style, project.widgets.map((w) => [w.id, w.type, w.importance, w.placement])]);
  return useMemo(() => {
    const st = useProjectStore.getState();
    const can = Object.fromEntries(WIDGET_ORDER.map((t) => [t, st.canAdd(t)])) as Record<WidgetType, boolean>;
    return { can, any: Object.values(can).some(Boolean) };
    // key가 구조적 변화만 담는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
