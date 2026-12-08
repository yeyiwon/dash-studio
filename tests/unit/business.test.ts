import { describe, expect, it } from 'vitest';
import { squarify, waterfallBars } from '@/widgets/business';

describe('waterfall', () => {
  it('running totals, totals ignore input value', () => {
    const b = waterfallBars([
      { label: '매출', value: 100 },
      { label: '원가', value: -40 },
      { label: '총이익', value: 999, total: true },
      { label: '기타', value: 5 },
      { label: '이익', value: 0, total: true },
    ]);
    expect(b.map((x) => [x.kind, x.from, x.to])).toEqual([
      ['up', 0, 100],
      ['down', 100, 60],
      ['total', 0, 60],
      ['up', 60, 65],
      ['total', 0, 65],
    ]);
  });
});

describe('treemap', () => {
  it('areas proportional to values, inside bounds, no overlap', () => {
    const items = [6, 6, 4, 3, 2, 2, 1].map((v, i) => ({ label: `i${i}`, value: v }));
    const W = 600;
    const H = 400;
    const t = squarify(items, W, H);
    const total = 24;
    expect(t).toHaveLength(7);
    for (const r of t) {
      expect((r.w * r.h) / (W * H)).toBeCloseTo(r.value / total, 6);
      expect(r.x).toBeGreaterThanOrEqual(-1e-6);
      expect(r.y).toBeGreaterThanOrEqual(-1e-6);
      expect(r.x + r.w).toBeLessThanOrEqual(W + 1e-6);
      expect(r.y + r.h).toBeLessThanOrEqual(H + 1e-6);
    }
    for (let i = 0; i < t.length; i++)
      for (let j = i + 1; j < t.length; j++) {
        const a = t[i];
        const b = t[j];
        const ov = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        expect(ov).toBeLessThan(1e-6);
      }
  });
  it('drops zero/negative values', () => {
    expect(squarify([{ label: 'a', value: 0 }, { label: 'b', value: -3 }, { label: 'c', value: 2 }], 100, 100)).toHaveLength(1);
  });
});
