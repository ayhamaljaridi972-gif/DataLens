import { describe, expect, it } from 'vitest';
import { computeNumericSummary, computeQuantileSorted } from '@/engine/stats/descriptive';

describe('computeNumericSummary', () => {
  it('returns null for empty or all-missing input', () => {
    expect(computeNumericSummary([])).toBeNull();
    expect(computeNumericSummary([null, undefined, Number.NaN, Number.POSITIVE_INFINITY])).toBeNull();
  });

  it('computes exact descriptive stats for a standard sample', () => {
    const summary = computeNumericSummary([2, 4, 4, 4, 5, 5, 7, 9]);
    expect(summary).not.toBeNull();
    expect(summary?.count).toBe(8);
    expect(summary?.missingCount).toBe(0);
    expect(summary?.min).toBe(2);
    expect(summary?.max).toBe(9);
    expect(summary?.sum).toBe(40);
    expect(summary?.mean).toBeCloseTo(5, 12);
    // Sample variance = 32 / 7
    expect(summary?.varianceSample).toBeCloseTo(32 / 7, 12);
    expect(summary?.stdDevSample).toBeCloseTo(Math.sqrt(32 / 7), 12);
    expect(summary?.median).toBeCloseTo(4.5, 12);
    expect(summary?.q1).toBeCloseTo(4, 12);
    expect(summary?.q3).toBeCloseTo(5.5, 12);
    expect(summary?.iqr).toBeCloseTo(1.5, 12);
  });

  it('handles single-element input safely without division by zero', () => {
    const summary = computeNumericSummary([42]);
    expect(summary).toMatchObject({
      count: 1,
      missingCount: 0,
      min: 42,
      max: 42,
      mean: 42,
      varianceSample: 0,
      stdDevSample: 0,
      median: 42,
      q1: 42,
      q3: 42,
      iqr: 0,
    });
  });

  it('maintains numerical stability for large shifted values (Welford algorithm)', () => {
    const base = 1e9;
    const summary = computeNumericSummary([base + 4, base + 7, base + 13, base + 16]);
    expect(summary?.mean).toBeCloseTo(base + 10, 6);
    expect(summary?.varianceSample).toBeCloseTo(30, 6);
    expect(summary?.stdDevSample).toBeCloseTo(Math.sqrt(30), 6);
  });

  it('ignores non-finite and null values while tracking missingCount', () => {
    const summary = computeNumericSummary([10, null, 20, undefined, Number.NaN, 30]);
    expect(summary?.count).toBe(3);
    expect(summary?.missingCount).toBe(3);
    expect(summary?.mean).toBeCloseTo(20, 12);
  });
});

describe('computeQuantileSorted', () => {
  it('returns NaN for empty arrays', () => {
    expect(Number.isNaN(computeQuantileSorted([], 0.5))).toBe(true);
  });

  it('clamps probability outside [0, 1]', () => {
    expect(computeQuantileSorted([1, 2, 3], -0.5)).toBe(1);
    expect(computeQuantileSorted([1, 2, 3], 1.5)).toBe(3);
  });
});
