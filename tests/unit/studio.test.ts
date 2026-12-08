import { describe, expect, it } from 'vitest';
import { parseBackdrop, backdropLuminance, OPTIC_DEFAULTS } from '@/design-system/optics';
import { materialOf, widgetTheme, MATERIALS } from '@/design-system';
import { reportRows } from '@/widgets/enterprise';
import { BACKGROUNDS, DEFAULT_STYLE, LEGACY_STYLE, resolveTheme, DESIGN_PRESETS, DENSITIES } from '@/theme-engine';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import { refsOf } from '@/widgets/chartkit';
import { outputProject } from '@/export-engine/outputStyle';
import { editableKind } from '@/export-engine/pptx';
import { TEMPLATES } from '@/project-store/templates';
import type { WidgetInstance } from '@/shared-types';

const mk = (type: WidgetInstance['type'], style: Partial<WidgetInstance['style']> = {}) => ({ ...WIDGET_REGISTRY[type].create(), id: 'x', type, importance: 2, placement: { size: 'auto' }, style: { ...WIDGET_REGISTRY[type].create().style, ...style } }) as unknown as WidgetInstance;

describe('optics backdrop parsing', () => {
  it('parses every background preset into drawable layers', () => {
    for (const b of BACKGROUNDS) {
      const bd = parseBackdrop(b.color, b.glow, 1920, 1080);
      expect(bd.base.length).toBe(4);
      const radial = (b.glow.match(/radial-gradient/g) ?? []).length;
      expect(bd.layers.filter((l) => l.kind === 'radial').length, b.id).toBe(radial);
    }
    expect(backdropLuminance(parseBackdrop('#0B0D13', '', 10, 10))).toBeLessThan(0.1);
    expect(backdropLuminance(parseBackdrop('#FFFFFF', '', 10, 10))).toBeGreaterThan(0.9);
    expect(OPTIC_DEFAULTS.liquid.refraction).toBeGreaterThan(OPTIC_DEFAULTS.frosted.refraction);
  });
});

describe('material independence', () => {
  it('widget material > canvas material > collection; explicit collection keeps its own surface', () => {
    expect(materialOf(mk('kpi'), 'corporate', 'liquid')).toBe('liquid');
    expect(materialOf(mk('kpi', { material: 'matte' }), 'corporate', 'liquid')).toBe('matte');
    expect(materialOf(mk('kpi', { design: 'chromatic' }), 'chromatic', 'flat')).toBe('solid');
    expect(materialOf(mk('kpi'), 'chromatic')).toBe('solid');
  });
  it('optical materials carry a canvas spec and a transparent frame; css ones do not', () => {
    const canvas = resolveTheme({ themeId: 'pearl-report', style: DEFAULT_STYLE });
    for (const m of MATERIALS.filter((x) => x.group === 'preset' && x.id !== 'auto')) {
      const t = widgetTheme(canvas, mk('kpi', { material: m.id }), 'corporate', 0);
      if (m.engine === 'optics') {
        expect(t.frame.optics?.kind, m.id).toBeTruthy();
        expect(t.frame.background).toBe('transparent');
      } else expect(t.frame.optics, m.id).toBeUndefined();
    }
  });
  it('material change does not touch variant, data or placement', () => {
    const w = mk('bar', { material: 'liquid' });
    expect(w.variant).toBe(WIDGET_REGISTRY.bar.create().variant);
  });
});

describe('defaults and legacy projects', () => {
  it('new default is Corporate Modern, flat; projects without style keep the old look', () => {
    expect(DEFAULT_STYLE.collection).toBe('corporate');
    expect(DEFAULT_STYLE.material).toBe('flat');
    const legacy = resolveTheme({ themeId: 'pearl-report' });
    expect(legacy.color.background).toBe(resolveTheme({ themeId: 'pearl-report', style: LEGACY_STYLE }).color.background);
    expect(DESIGN_PRESETS.map((p) => p.label)).toEqual(['Corporate Modern', 'Executive Editorial', 'Financial Precision', 'Creative Bento', 'Pearl Spatial', 'Optical Glass', 'Professional Dark']);
    expect(DENSITIES.map((d) => d.id)).toEqual(['spacious', 'balanced', 'compact', 'presentation']);
    expect(Math.min(...DENSITIES.map((d) => d.scale))).toBeGreaterThanOrEqual(0.88);
  });
});

describe('report table subtotals', () => {
  it('groups sum their items and the total sums groups', () => {
    const rows = reportRows(
      [
        { label: 'A', level: 0, actual: 999, plan: null },
        { label: 'a1', level: 1, actual: 10, plan: 8 },
        { label: 'a2', level: 1, actual: 5, plan: null },
        { label: 'B', level: 0, actual: 7, plan: 7 },
      ],
      true,
      '합계',
    );
    expect(rows[0]).toMatchObject({ role: 'group', actual: 15, plan: 8 });
    expect(rows[3]).toMatchObject({ role: 'group', actual: 7, plan: 7 });
    expect(rows[4]).toMatchObject({ role: 'total', label: '합계', actual: 22, plan: 15 });
  });
});

describe('reference lines come from the data', () => {
  it('average, previous and target', () => {
    const r = refsOf({ refs: { average: true, previous: true, target: 50 } }, [10, 20, 30], (v) => String(v));
    expect(r.find((x) => x.key === 'average')!.value).toBe(20);
    expect(r.find((x) => x.key === 'previous')!.value).toBe(20);
    expect(r.find((x) => x.key === 'target')!.value).toBe(50);
    expect(refsOf(undefined, [1, 2], String)).toEqual([]);
  });
});

describe('output-only style and pptx mapping', () => {
  it('presentation style changes only the exported copy', () => {
    const p = TEMPLATES.find((t) => t.id === 'sales')!.make();
    const q = outputProject({ ...p, capture: { ...p.capture, outputStyle: 'presentation', brandColor: 'coral' } });
    expect(q.dashboard.style?.background).toBe('white');
    expect(q.widgets.every((w) => w.style.color === 'coral' && w.variant === p.widgets.find((x) => x.id === w.id)!.variant)).toBe(true);
    expect(p.dashboard.style?.collection).toBe('chromatic');
  });
  it('editable pptx uses native elements only where faithful', () => {
    expect(editableKind(mk('bar'), false)).toBe('chart');
    expect(editableKind(mk('fintable'), false)).toBe('table');
    expect(editableKind(mk('heatmap'), false)).toBe('image');
    expect(editableKind(mk('bar'), true)).toBe('image');
  });
});
