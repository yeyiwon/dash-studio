import { it } from 'vitest';
import fs from 'node:fs';
import type { LayoutResult, WidgetInstance } from '@/shared-types';
import { computeLayout, autoOrder, insertionIndex, placeNew } from '@/layout-engine';
import { smartLayout, placeWithIntent } from '@/layout-engine/intelligent';
import { evaluate } from '@/layout-engine/quality';
import { editArea } from '@/canvas';
import { countScenario, template, BUSINESS } from '../bench/scenarios';
const COL: Record<string, string> = { kpi: '#2563eb', kpigroup: '#2563eb', progress: '#0891b2', gauge: '#0891b2', status: '#2563eb', area: '#7c3aed', line: '#7c3aed', bar: '#9333ea', combo: '#7c3aed', donut: '#c026d3', treemap: '#c026d3', stacked: '#c026d3', table: '#64748b', fintable: '#64748b', variance: '#64748b', insight: '#d97706', text: '#d97706' };
function svg(title: string, ws: WidgetInstance[], l: LayoutResult, area: { width: number; height: number; gap: number }) {
  const s = 0.22, cw = (area.width - area.gap * (l.grid.cols - 1)) / l.grid.cols, rh = (area.height - area.gap * (l.grid.baseRows - 1)) / l.grid.baseRows;
  const q = evaluate({ items: l.items, widgets: ws, area: area as never, grid: l.grid, overflow: l.overflow });
  const r = l.items.map((i) => { const w = ws.find((x) => x.id === i.widgetId)!; const x = i.x * (cw + area.gap), y = i.y * (rh + area.gap), W = i.w * cw + (i.w - 1) * area.gap, H = i.h * rh + (i.h - 1) * area.gap; return `<rect x="${x * s}" y="${y * s}" width="${W * s}" height="${H * s}" rx="4" fill="${COL[w.type] ?? '#999'}" opacity=".85"/><text x="${x * s + 5}" y="${y * s + 13}" font-size="11" fill="#fff">${w.type}</text>`; }).join('');
  return `<figure><figcaption>${title} · ${q.total.toFixed(3)}</figcaption><svg width="${area.width * s}" height="${area.height * s}" style="background:#eee">${r}</svg></figure>`;
}
it('viz', () => {
  const area = editArea(template('blank'));
  const parts: string[] = [];
  for (const n of [2, 3, 5, 8, 10]) {
    const ws = countScenario(n);
    let wo: WidgetInstance[] = [], lo = computeLayout([], 'balanced', area);
    let wn: WidgetInstance[] = [], ln = lo;
    for (const w of ws) { const p = placeNew({ widgets: wo, layout: lo, mode: 'balanced', area }, w); if (p) { const at = insertionIndex(wo, w); wo = [...wo.slice(0, at), w, ...wo.slice(at)]; lo = p.layout; } const q = placeWithIntent({ widgets: wn, layout: ln, mode: 'balanced', area }, w); if (q) { wn = q.widgets; ln = q.layout; } }
    const o = autoOrder(ws); const s = smartLayout(ws, 'balanced', area);
    parts.push(`<section><h3>${n}개</h3>${svg('old 추가', wo, lo, area)}${svg('new 추가', wn, ln, area)}${svg('old 자동', o, computeLayout(o, 'balanced', area), area)}${svg('new 자동 ' + s.candidate, s.widgets, s.layout, area)}</section>`);
  }
  for (const b of BUSINESS) { const p = template(b.id); const a = editArea(p); const o = autoOrder(p.widgets); const s = smartLayout(p.widgets, p.layoutMode, a); parts.push(`<section><h3>${b.label}</h3>${svg('old 자동', o, computeLayout(o, p.layoutMode, a), a)}${svg('new 자동 ' + s.candidate, s.widgets, s.layout, a)}</section>`); }
  fs.writeFileSync('scratch/viz.html', `<html><body style="font:12px sans-serif"><style>section{display:flex;gap:12px;align-items:flex-start}figure{margin:4px}h3{width:70px}</style>${parts.join('')}</body></html>`);
});
