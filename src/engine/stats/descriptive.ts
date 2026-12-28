import type { NumericSummary } from '@/types/dataset';

/**
 * Computes numerically stable descriptive statistics using Welford's online algorithm
 * for mean and sample variance, and linear interpolation (R-7 / Excel PERCENTILE.INC)
 * for quartiles and median.
 */
export function computeNumericSummary(
  values: readonly (number | null | undefined)[],
): NumericSummary | null {
  const finiteValues: number[] = [];
  let missingCount = 0;

  let count = 0;
  let mean = 0;
  let m2 = 0;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let sum = 0;

  for (let i = 0; i < values.length; i += 1) {
    const raw = values[i];
    if (raw === null || raw === undefined || !Number.isFinite(raw)) {
      missingCount += 1;
      continue;
    }

    finiteValues.push(raw);
    count += 1;
    sum += raw;

    if (raw < min) min = raw;
    if (raw > max) max = raw;

    const delta = raw - mean;
    mean += delta / count;
    const delta2 = raw - mean;
    m2 += delta * delta2;
  }

  if (count === 0) {
    return null;
  }

  finiteValues.sort((a, b) => a - b);

  const varianceSample = count > 1 ? m2 / (count - 1) : 0;
  const stdDevSample = Math.sqrt(varianceSample);

  const q1 = computeQuantileSorted(finiteValues, 0.25);
  const median = computeQuantileSorted(finiteValues, 0.5);
  const q3 = computeQuantileSorted(finiteValues, 0.75);

  return {
    count,
    missingCount,
    min,
    max,
    sum,
    mean,
    varianceSample,
    stdDevSample,
    median,
    q1,
    q3,
    iqr: q3 - q1,
  };
}

/**
 * Computes the p-th quantile (0 <= p <= 1) of a pre-sorted non-empty numeric array
 * using Type-7 linear interpolation (matches Excel PERCENTILE.INC and NumPy default).
 */
export function computeQuantileSorted(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) {
    return Number.NaN;
  }
  if (sorted.length === 1) {
    return sorted[0] ?? Number.NaN;
  }
  const clamped = Math.min(1, Math.max(0, p));
  const position = clamped * (sorted.length - 1);
  const lowerIdx = Math.floor(position);
  const upperIdx = Math.ceil(position);
  const lower = sorted[lowerIdx] ?? Number.NaN;
  const upper = sorted[upperIdx] ?? Number.NaN;

  if (lowerIdx === upperIdx) {
    return lower;
  }
  const weight = position - lowerIdx;
  return lower + weight * (upper - lower);
}
