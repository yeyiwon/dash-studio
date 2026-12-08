import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '@/project-store/templates';
import { COLLECTIONS, PLANNED_COLLECTIONS, widgetTheme } from '@/design-system';
import { WIDGET_REGISTRY } from '@/widgets/registry';
import { resolveTheme, DEFAULT_STYLE } from '@/theme-engine';
import { canUse, betaEntitlements, isEntitlements } from '@/entitlements';
import { PLANS } from '@/entitlements/plans';
import { checkFileSize, checkTable, IMPORT_LIMITS } from '@/data-engine';
import { parseBackup, sanitizeProject } from '@/persistence';

const CORE = ['blank', 'finance', 'executive', 'sales', 'analytics', 'project', 'personal', 'learning'];

describe('templates', () => {
  it('has the 8 core templates, each fitting without overflow', () => {
    const core = TEMPLATES.filter((t) => !t.group).map((t) => t.id);
    expect(core).toEqual(CORE);
    for (const id of CORE) {
      const p = TEMPLATES.find((t) => t.id === id)!.make();
      expect(p.layout.overflow, id).toEqual([]);
    }
  });
  it('core templates differ in structure and design (not only title/color)', () => {
    const sigs = CORE.filter((id) => id !== 'blank').map((id) => {
      const p = TEMPLATES.find((t) => t.id === id)!.make();
      return { id, collection: p.dashboard.style?.collection, types: p.widgets.map((w) => `${w.type}:${w.variant}`).sort().join(',') };
    });
    expect(new Set(sigs.map((s) => s.types)).size).toBe(sigs.length);
    expect(new Set(sigs.map((s) => s.collection)).size).toBeGreaterThanOrEqual(6);
  });
  it('every seeded variant exists', () => {
    for (const t of TEMPLATES) for (const w of t.make().widgets) expect(WIDGET_REGISTRY[w.type].variants.some((v) => v.id === w.variant), `${t.id} ${w.type}:${w.variant}`).toBe(true);
  });
});

describe('collections', () => {
  it('exposes 7 implemented collections and no planned placeholders', () => {
    expect(COLLECTIONS.map((c) => c.label)).toEqual(['Corporate Modern', 'Chromatic Bento', 'Pearl Optical', 'Swiss Editorial', 'Orbital Dark', 'Soft Organic', 'Graphic Modernism']);
    expect(PLANNED_COLLECTIONS).toEqual([]);
  });
  it('each collection produces distinct widget tokens', () => {
    const canvas = resolveTheme({ themeId: 'pearl-report', style: DEFAULT_STYLE });
    const w = { ...WIDGET_REGISTRY.kpi.create(), id: 'k', type: 'kpi', importance: 2, placement: { size: 'auto' } } as never;
    const sigs = COLLECTIONS.map((c) => {
      const t = widgetTheme(canvas, w, c.id, 0);
      return JSON.stringify([t.frame.background, t.frame.border, t.numberWeight, t.radius.widget, t.chart.barEnd]);
    });
    expect(new Set(sigs).size).toBe(COLLECTIONS.length);
  });
  it('showcase variants are real', () => {
    for (const c of COLLECTIONS) for (const s of c.showcase) expect(WIDGET_REGISTRY[s.type].variants.some((v) => v.id === s.variant)).toBe(true);
  });
});

describe('entitlements', () => {
  it('free features work without server; paid ones need a server-issued entitlement', () => {
    expect(canUse('editor', null)).toBe(true);
    expect(canUse('export-pro', null)).toBe(false);
    expect(canUse('pack:extra', null)).toBe(false);
    expect(canUse('brand-free', { ...betaEntitlements(), source: 'client' as never })).toBe(false);
    expect(canUse('export-pro', betaEntitlements())).toBe(true);
    expect(canUse('pack:extra', betaEntitlements())).toBe(false);
    expect(isEntitlements(betaEntitlements())).toBe(true);
    expect(isEntitlements({ plan: 'studio-pro', features: [], source: 'localStorage' })).toBe(false);
  });
  it('paid plans are marked planned (not purchasable)', () => {
    expect(PLANS.filter((p) => p.priceKrw > 0).every((p) => p.status === 'planned')).toBe(true);
  });
});

describe('import limits', () => {
  it('rejects oversize files and tables, trims long cells', () => {
    expect(() => checkFileSize(IMPORT_LIMITS.bytes + 1)).toThrow();
    expect(() => checkFileSize(1000)).not.toThrow();
    expect(() => checkTable(Array.from({ length: IMPORT_LIMITS.rows + 2 }, () => ['a']))).toThrow();
    expect(() => checkTable([Array.from({ length: IMPORT_LIMITS.cols + 1 }, () => 'x')])).toThrow();
    const t = checkTable([['=HYPERLINK("http://x")', 'y'.repeat(5000)]]);
    expect(t[0][0]).toBe('=HYPERLINK("http://x")');
    expect((t[0][1] as string).length).toBe(IMPORT_LIMITS.cellChars);
  });
});

describe('backup sanitizing', () => {
  it('strips non data-URL images and validates templates', () => {
    const p = TEMPLATES.find((t) => t.id === 'blank')!.make();
    const img = { ...WIDGET_REGISTRY.image.create(), id: 'i', type: 'image', importance: 2, placement: { size: 'auto' }, data: { src: 'https://evil.example/x.png', fit: 'cover', caption: '' } } as never;
    const dirty = { ...p, widgets: [img], dashboard: { ...p.dashboard, report: { logo: 'javascript:alert(1)' } } };
    const clean = sanitizeProject(dirty as never);
    expect((clean.widgets[0].data as { src: string }).src).toBe('');
    expect(clean.dashboard.report?.logo).toBe('');
    const ok = 'data:image/png;base64,iVBORw0KGgo=';
    expect((sanitizeProject({ ...dirty, widgets: [{ ...(img as object), data: { src: ok } }] } as never).widgets[0].data as { src: string }).src).toBe(ok);
    expect(() => parseBackup(JSON.stringify({ format: 'dash-studio-backup', version: 1, projects: [], templates: [{ name: 'x', project: { nope: 1 } }] }))).toThrow();
  });
});
