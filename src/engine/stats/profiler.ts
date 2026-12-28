import type { CellValue, ColumnProfile, ColumnSchema, DataQualityIssue } from '@/types/dataset';
import { analyzeColumnType, isMissingCell, parseNumericCandidate } from '@/validators/columnInference';
import { computeNumericSummary } from './descriptive';

export interface ColumnProfileResult {
  readonly profile: ColumnProfile;
  readonly issues: readonly DataQualityIssue[];
}

export function profileColumnWithIssues(
  column: Omit<ColumnSchema, 'inferredType' | 'nullable'>,
  values: readonly CellValue[],
): ColumnProfileResult {
  let nullCount = 0;
  const uniques = new Set<string>();
  const issues: DataQualityIssue[] = [];

  for (let i = 0; i < values.length; i += 1) {
    const cell = values[i] ?? null;
    if (isMissingCell(cell)) {
      nullCount += 1;
      continue;
    }
    uniques.add(typeof cell === 'string' ? cell.trim() : String(cell));
  }

  const totalCount = values.length;
  const nonNullCount = totalCount - nullCount;
  const diag = analyzeColumnType(values);
  const inferredType = diag.inferredType;

  const schema: ColumnSchema = {
    ...column,
    inferredType,
    nullable: nullCount > 0,
  };

  if (inferredType === 'empty' && totalCount > 0) {
    issues.push({
      rowIndex: null,
      columnName: column.name,
      severity: 'warning',
      code: 'EMPTY_COLUMN',
      message: `Column "${column.name}" contains only missing or empty values.`,
      suggestedAction: 'Consider dropping this column before running statistical analysis.',
    });
  } else if (totalCount > 0 && nullCount / totalCount > 0.2) {
    const pct = Math.round((nullCount / totalCount) * 100);
    issues.push({
      rowIndex: null,
      columnName: column.name,
      severity: 'warning',
      code: 'HIGH_MISSING_RATE',
      message: `Column "${column.name}" has ${pct}% missing values (${nullCount}/${totalCount}).`,
      suggestedAction: 'Review missingness before computing aggregates or correlations.',
    });
  }

  if (diag.sentinelMissingCount > 0) {
    issues.push({
      rowIndex: null,
      columnName: column.name,
      severity: 'warning',
      code: 'SENTINEL_NULL',
      message: `Column "${column.name}" contains ${diag.sentinelMissingCount} sentinel missing value(s) (e.g., N/A, -).`,
      suggestedAction: 'These values were treated as missing during inference and profiling.',
    });
  }

  if (diag.isMixedType) {
    issues.push({
      rowIndex: null,
      columnName: column.name,
      severity: 'warning',
      code: 'MIXED_TYPES',
      message: `Column "${column.name}" contains mixed value types and defaulted to string.`,
      suggestedAction: 'Standardize invalid or non-matching cells to restore strict numeric/date typing.',
    });
  }

  if (inferredType === 'integer' || inferredType === 'number') {
    const numericValues = values.map((v) => parseNumericCandidate(v));
    const numeric = computeNumericSummary(numericValues);
    if (numeric) {
      return {
        profile: {
          column: schema,
          totalCount,
          nonNullCount,
          nullCount,
          uniqueCount: uniques.size,
          numeric,
        },
        issues,
      };
    }
  }

  return {
    profile: {
      column: schema,
      totalCount,
      nonNullCount,
      nullCount,
      uniqueCount: uniques.size,
    },
    issues,
  };
}

export function profileColumn(
  column: Omit<ColumnSchema, 'inferredType' | 'nullable'>,
  values: readonly CellValue[],
): ColumnProfile {
  return profileColumnWithIssues(column, values).profile;
}
