import type { CellValue, ColumnProfile, DatasetPreview } from '@/types/dataset';
import { isMissingCell, parseNumericCandidate } from '@/validators/columnInference';

export interface HistogramBin {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly count: number;
  readonly percent: number;
}

export interface CategoryBar {
  readonly label: string;
  readonly count: number;
  readonly percent: number;
  readonly isOther?: boolean;
}

export interface ScatterPoint {
  readonly x: number;
  readonly y: number;
  readonly rowIndex: number;
}

export interface ScatterAnalysis {
  readonly points: readonly ScatterPoint[];
  readonly totalPairs: number;
  readonly sampled: boolean;
  readonly correlation: number | null;
  readonly slope: number | null;
  readonly intercept: number | null;
  readonly xMin: number;
  readonly xMax: number;
  readonly yMin: number;
  readonly yMax: number;
}

export interface CompletenessBar {
  readonly columnName: string;
  readonly inferredType: ColumnProfile['column']['inferredType'];
  readonly nonNullCount: number;
  readonly nullCount: number;
  readonly totalCount: number;
  readonly completePct: number;
  readonly missingPct: number;
}

export interface TypeBreakdownItem {
  readonly type: ColumnProfile['column']['inferredType'];
  readonly count: number;
  readonly percent: number;
}

const MAX_SCATTER_POINTS = 500;

function formatCompactBound(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${(value / 1_000).toFixed(1)}k`;
  if (Number.isInteger(value)) return String(value);
  return abs >= 100 ? value.toFixed(0) : value.toFixed(1);
}

export function extractColumnValues(
  preview: DatasetPreview,
  columnIndex: number,
): readonly CellValue[] {
  return preview.rows.map((row) => row[columnIndex] ?? null);
}

export function computeHistogram(
  values: readonly CellValue[],
  desiredBins?: number,
): readonly HistogramBin[] {
  const nums: number[] = [];
  for (let i = 0; i < values.length; i += 1) {
    const parsed = parseNumericCandidate(values[i] ?? null);
    if (parsed !== null && Number.isFinite(parsed)) {
      nums.push(parsed);
    }
  }
  if (nums.length === 0) return [];

  let min = nums[0]!;
  let max = nums[0]!;
  for (let i = 1; i < nums.length; i += 1) {
    const v = nums[i]!;
    if (v < min) min = v;
    if (v > max) max = v;
  }

  if (min === max) {
    return [
      {
        label: formatCompactBound(min),
        min,
        max,
        count: nums.length,
        percent: 100,
      },
    ];
  }

  const autoBins = Math.round(Math.sqrt(nums.length));
  const binCount = Math.min(18, Math.max(5, desiredBins ?? autoBins));
  const step = (max - min) / binCount;
  const counts = new Array<number>(binCount).fill(0);

  for (let i = 0; i < nums.length; i += 1) {
    const v = nums[i]!;
    const rawIdx = Math.floor((v - min) / step);
    const idx = Math.min(binCount - 1, Math.max(0, rawIdx));
    counts[idx] = (counts[idx] ?? 0) + 1;
  }

  const total = nums.length;
  return counts.map((count, i) => {
    const binMin = min + i * step;
    const binMax = i === binCount - 1 ? max : binMin + step;
    return {
      label: `${formatCompactBound(binMin)} – ${formatCompactBound(binMax)}`,
      min: binMin,
      max: binMax,
      count,
      percent: total > 0 ? (count / total) * 100 : 0,
    };
  });
}

export function computeCategoryCounts(
  values: readonly CellValue[],
  topN = 10,
  otherLabel = 'Other',
): readonly CategoryBar[] {
  const counts = new Map<string, number>();
  let total = 0;

  for (let i = 0; i < values.length; i += 1) {
    const cell = values[i] ?? null;
    if (isMissingCell(cell)) continue;
    const key = typeof cell === 'string' ? cell.trim() : String(cell);
    if (key.length === 0) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    total += 1;
  }

  if (total === 0) return [];

  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const top = sorted.slice(0, topN);
  const rest = sorted.slice(topN);

  const result: CategoryBar[] = top.map(([label, count]) => ({
    label,
    count,
    percent: (count / total) * 100,
  }));

  if (rest.length > 0) {
    const otherCount = rest.reduce((acc, [, c]) => acc + c, 0);
    result.push({
      label: otherLabel,
      count: otherCount,
      percent: (otherCount / total) * 100,
      isOther: true,
    });
  }

  return result;
}

export function computeScatterAnalysis(
  xValues: readonly CellValue[],
  yValues: readonly CellValue[],
): ScatterAnalysis | null {
  const allPairs: ScatterPoint[] = [];
  const len = Math.min(xValues.length, yValues.length);

  for (let i = 0; i < len; i += 1) {
    const x = parseNumericCandidate(xValues[i] ?? null);
    const y = parseNumericCandidate(yValues[i] ?? null);
    if (x !== null && y !== null && Number.isFinite(x) && Number.isFinite(y)) {
      allPairs.push({ x, y, rowIndex: i + 1 });
    }
  }

  if (allPairs.length < 2) return null;

  let sumX = 0;
  let sumY = 0;
  let xMin = allPairs[0]!.x;
  let xMax = allPairs[0]!.x;
  let yMin = allPairs[0]!.y;
  let yMax = allPairs[0]!.y;

  for (let i = 0; i < allPairs.length; i += 1) {
    const p = allPairs[i]!;
    sumX += p.x;
    sumY += p.y;
    if (p.x < xMin) xMin = p.x;
    if (p.x > xMax) xMax = p.x;
    if (p.y < yMin) yMin = p.y;
    if (p.y > yMax) yMax = p.y;
  }

  const n = allPairs.length;
  const meanX = sumX / n;
  const meanY = sumY / n;

  let sXX = 0;
  let sYY = 0;
  let sXY = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = allPairs[i]!.x - meanX;
    const dy = allPairs[i]!.y - meanY;
    sXX += dx * dx;
    sYY += dy * dy;
    sXY += dx * dy;
  }

  const correlation =
    sXX > 0 && sYY > 0 ? Math.max(-1, Math.min(1, sXY / Math.sqrt(sXX * sYY))) : null;
  const slope = sXX > 0 ? sXY / sXX : null;
  const intercept = slope !== null ? meanY - slope * meanX : null;

  let points = allPairs;
  let sampled = false;
  if (allPairs.length > MAX_SCATTER_POINTS) {
    const stride = allPairs.length / MAX_SCATTER_POINTS;
    const next: ScatterPoint[] = [];
    for (let i = 0; i < MAX_SCATTER_POINTS; i += 1) {
      next.push(allPairs[Math.floor(i * stride)]!);
    }
    points = next;
    sampled = true;
  }

  return {
    points,
    totalPairs: allPairs.length,
    sampled,
    correlation,
    slope,
    intercept,
    xMin,
    xMax,
    yMin,
    yMax,
  };
}

export function computeCompletenessBars(
  profiles: readonly ColumnProfile[],
): readonly CompletenessBar[] {
  return profiles.map((p) => {
    const total = p.totalCount;
    const completePct = total > 0 ? (p.nonNullCount / total) * 100 : 0;
    const missingPct = total > 0 ? (p.nullCount / total) * 100 : 0;
    return {
      columnName: p.column.name,
      inferredType: p.column.inferredType,
      nonNullCount: p.nonNullCount,
      nullCount: p.nullCount,
      totalCount: total,
      completePct,
      missingPct,
    };
  });
}

export function computeTypeBreakdown(
  profiles: readonly ColumnProfile[],
): readonly TypeBreakdownItem[] {
  const counts = new Map<ColumnProfile['column']['inferredType'], number>();
  for (const p of profiles) {
    const t = p.column.inferredType;
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  const total = profiles.length || 1;
  return Array.from(counts.entries())
    .map(([type, count]) => ({ type, count, percent: (count / total) * 100 }))
    .sort((a, b) => b.count - a.count);
}
