import { describe, expect, it } from 'vitest';
import { varianceRows, statusWord } from '@/widgets/report';
import { deltaOf, judge } from '@/widgets/format';

describe('comparison math', () => {
  it('percent KPIs change in percentage points, others in percent', () => {
    expect(deltaOf(12.5, 10, 'percent')).toEqual({ amount: 2.5, unit: '%p' });
    expect(deltaOf(110, 100, 'currency')!.amount).toBeCloseTo(10);
    expect(deltaOf(5, 0, 'currency')).toBeNull(); // 0 대비 증감률은 정의되지 않음
    expect(deltaOf(5, null, 'count')).toBeNull();
    expect(deltaOf(-50, -100, 'currency')!.amount).toBeCloseTo(50); // 적자 축소 = +50%
  });

  it('polarity decides good/bad, not the sign', () => {
    expect(judge(8, 'up-good')).toBe('good');
    expect(judge(8, 'down-good')).toBe('bad');
    expect(judge(-3, 'down-good')).toBe('good');
    expect(judge(0.01, 'up-good')).toBe('flat');
  });

  it('variance rows: diff, rate, status, missing values', () => {
    const [a, b, c, d, e] = varianceRows(
      [
        { label: 'A', actual: 120, plan: 100 },
        { label: 'B', actual: 97, plan: 100 },
        { label: 'C', actual: 80, plan: 100 },
        { label: 'D', actual: null, plan: 100 },
        { label: 'E', actual: 10, plan: 0 },
      ],
      'up-good',
    );
    expect([a.diff, a.diffPct, a.rate, a.status]).toEqual([20, 20, 120, 'good']);
    expect(b.status).toBe('warn');
    expect(c.status).toBe('bad');
    expect([d.diff, d.status]).toEqual([null, 'none']);
    expect([e.diffPct, e.rate]).toEqual([null, null]); // 계획 0: 비율 계산 안 함
  });

  it('cost (down-good): under budget is good, over is bad', () => {
    const [under, over] = varianceRows([{ label: '비용', actual: 90, plan: 100 }, { label: '비용2', actual: 130, plan: 100 }], 'down-good');
    expect(under.status).toBe('good');
    expect(statusWord(under.status, 'down-good')).toBe('예산 내');
    expect(over.status).toBe('bad');
    expect(statusWord(over.status, 'down-good')).toBe('초과');
  });
});
