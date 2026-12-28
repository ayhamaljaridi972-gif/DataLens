export type CellValue = string | number | boolean | null;

export type ColumnType = 'number' | 'integer' | 'boolean' | 'date' | 'string' | 'empty';

export type SupportedFileFormat = 'csv' | 'tsv' | 'xlsx' | 'xls';

export type TextEncoding = 'utf-8' | 'windows-1256';

export type DataQualitySeverity = 'error' | 'warning';

export type DataQualityIssueCode =
  | 'BOM_STRIPPED'
  | 'ENCODING_FALLBACK'
  | 'MISSING_HEADER'
  | 'DUPLICATE_HEADER'
  | 'TRIMMED_HEADER'
  | 'RAGGED_ROW'
  | 'PARSE_WARNING'
  | 'MERGED_CELLS'
  | 'EMPTY_COLUMN'
  | 'HIGH_MISSING_RATE'
  | 'MIXED_TYPES'
  | 'SENTINEL_NULL'
  | 'CACHED_FORMULA_VALUE'
  | 'CORRUPT_HEADER_BYTES';

export interface DataQualityIssue {
  /** 1-based data row index, 0 for header row, or null for file/column-level issues. */
  readonly rowIndex: number | null;
  readonly columnName: string | null;
  readonly severity: DataQualitySeverity;
  readonly code: DataQualityIssueCode;
  readonly message: string;
  readonly suggestedAction: string;
}

export interface DataQualityReport {
  readonly issues: readonly DataQualityIssue[];
  readonly totalIssueCount: number;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly truncated: boolean;
}

export interface ColumnSchema {
  readonly id: string;
  readonly name: string;
  readonly index: number;
  readonly inferredType: ColumnType;
  readonly nullable: boolean;
}

export interface DatasetMetadata {
  readonly id: string;
  readonly fileName: string;
  readonly format: SupportedFileFormat;
  readonly fileSizeBytes: number;
  readonly rowCount: number;
  readonly columnCount: number;
  readonly sheetName?: string;
  readonly sheetNames?: readonly string[];
  readonly delimiter?: string;
  readonly encoding?: TextEncoding;
  readonly parsedAtIso: string;
  readonly durationMs: number;
}

export interface NumericSummary {
  readonly count: number;
  readonly missingCount: number;
  readonly min: number;
  readonly max: number;
  readonly sum: number;
  readonly mean: number;
  readonly varianceSample: number;
  readonly stdDevSample: number;
  readonly median: number;
  readonly q1: number;
  readonly q3: number;
  readonly iqr: number;
}

export interface ColumnProfile {
  readonly column: ColumnSchema;
  readonly totalCount: number;
  readonly nonNullCount: number;
  readonly nullCount: number;
  readonly uniqueCount: number;
  readonly numeric?: NumericSummary;
}

export interface DatasetPreview {
  readonly metadata: DatasetMetadata;
  readonly columns: readonly ColumnSchema[];
  readonly rows: readonly (readonly CellValue[])[];
  readonly profiles: readonly ColumnProfile[];
  readonly qualityReport: DataQualityReport;
}
