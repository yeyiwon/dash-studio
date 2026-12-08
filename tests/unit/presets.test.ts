import { describe, expect, it } from 'vitest';
import { presetLayout, LAYOUT_PRESETS } from '@/layout-engine/presets';
import { validateLayout } from '@/layout-engine';
import { demoProject } from '@/project-store/demo';
import { TEMPLATES } from '@/project-store/templates';
import { editArea } from '@/canvas';

describe('layout presets', () => {
  // 견본 템플릿(한 종류 위젯만 모은 것)은 틀이 거절할 수 있다 — 그때는 이유가 있어야 한다
  const samples = new Set(TEMPLATES.filter((t) => t.id === 'chart-designs').map((t) => t.make().name));
  const projects = TEMPLATES.filter((t) => t.id !== 'blank').map((t) => t.make());
  it('every template fits its own canvas without overflow', () => {
    for (const p of projects) expect(p.layout.overflow, p.name).toEqual([]);
  });
  for (const p of [demoProject(), ...projects]) {
    for (const pr of LAYOUT_PRESETS) {
      it(`${p.name} × ${pr.label}: every widget placed once, no overlap, nothing added`, () => {
        const r = presetLayout(p.widgets, pr.id, editArea(p), p.layoutMode);
        if (samples.has(p.name) && !r.layout) return expect(r.reason).toBeTruthy();
        expect(r.layout, r.reason).not.toBeNull();
        if (!r.layout) return;
        expect(r.layout.items.map((i) => i.widgetId).sort()).toEqual(p.widgets.map((w) => w.id).sort());
        expect(validateLayout(r.layout.items, r.layout.grid)).toEqual([]);
      });
    }
  }
  it('deterministic', () => {
    const p = demoProject();
    expect(presetLayout(p.widgets, 'executive', editArea(p), 'balanced')).toEqual(presetLayout(p.widgets, 'executive', editArea(p), 'balanced'));
  });
  it('executive puts metrics on top row', () => {
    const p = demoProject();
    const r = presetLayout(p.widgets, 'executive', editArea(p), 'balanced').layout!;
    const kpis = p.widgets.filter((w) => w.type === 'kpi').map((w) => r.items.find((i) => i.widgetId === w.id)!);
    expect(kpis.every((k) => k.y === 0)).toBe(true);
  });
  it('too many widgets → refuses instead of shrinking', () => {
    const p = demoProject();
    const many = Array.from({ length: 30 }, (_, i) => ({ ...p.widgets[4], id: `x${i}` }));
    const r = presetLayout(many, 'executive', editArea(p), 'balanced');
    expect(r.layout).toBeNull();
    expect(r.reason).toBeTruthy();
  });
});
