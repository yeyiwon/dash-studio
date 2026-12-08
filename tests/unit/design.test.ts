import { describe, expect, test } from 'vitest';
import { COLLECTIONS, MATERIALS, widgetTheme } from '@/design-system';
import { pearlReport, resolveTheme } from '@/theme-engine';
import { demoWidgets } from '@/project-store/demo';
import { computeLayout } from '@/layout-engine';
import { contentArea } from '@/canvas';
import type { CollectionId, MaterialId, WidgetInstance } from '@/shared-types';

const kpi = demoWidgets()[0] as WidgetInstance;

describe('design system', () => {
  test('모든 컬렉션 × 재질 조합이 위젯 테마를 만든다', () => {
    for (const c of COLLECTIONS)
      for (const m of MATERIALS) {
        const t = widgetTheme(pearlReport, { ...kpi, style: { ...kpi.style, design: c.id, material: m.id } }, 'pearl', 0);
        expect(t.frame.background, `${c.id}/${m.id}`).toBeTruthy();
        expect(t.color.ink).toMatch(/^#|rgba/);
      }
  });

  test('컬러 면(solid): 밝은 강조색이면 검은 글자, 어두운 강조색이면 흰 글자', () => {
    const lime = widgetTheme(pearlReport, { ...kpi, style: { ...kpi.style, design: 'chromatic', color: 'lime' } }, 'pearl', 0);
    expect(lime.color.ink).toBe('#11130F');
    expect(lime.frame.background).toBe(pearlReport.palette.lime.solid);
    const ice = widgetTheme(pearlReport, { ...kpi, style: { ...kpi.style, design: 'chromatic', color: 'amethyst' } }, 'pearl', 0);
    expect(ice.color.ink).toBe('#FFFFFF');
    // 그래프 색이 면 색과 같아 보이지 않도록 램프가 잉크색으로 바뀐다
    expect(ice.palette.amethyst.solid).toBe('#FFFFFF');
  });

  test('컬렉션별 그래프 토큰이 다르다 (모양만 달라지고 수치는 그대로)', () => {
    const tok = (c: CollectionId) => widgetTheme(pearlReport, { ...kpi, style: { ...kpi.style, design: c } }, 'pearl', 0).chart;
    expect(tok('chromatic').barEnd).toBe('capsule');
    expect(tok('swiss').barEnd).toBe('square');
    expect(tok('swiss').area).toBe('none');
    expect(tok('orbital').glow).toBe(true);
  });

  test('디자인을 바꿔도 자동 배치는 그대로 (배치는 데이터·순서·크기에만 의존)', () => {
    const ws = demoWidgets();
    const area = contentArea(pearlReport, pearlReport.canvas);
    const a = computeLayout(ws, 'balanced', area);
    const styled = ws.map((w, i) => ({ ...w, style: { ...w.style, design: COLLECTIONS[i % 4].id, material: (['solid', 'glass', 'dark', 'pearl'] as MaterialId[])[i % 4] } }));
    expect(computeLayout(styled, 'balanced', area)).toEqual(a);
  });

  test('어두운 캔버스 배경이면 머리글 글자가 밝아진다', () => {
    const t = resolveTheme({ themeId: 'pearl-report', style: { background: 'night', radius: 24, gap: 24, numberStyle: 'semibold', collection: 'orbital' } });
    expect(t.canvasDark).toBe(true);
    expect(t.color.ink).toBe('#F2F4F8');
  });
});
