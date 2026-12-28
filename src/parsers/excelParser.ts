import * as XLSX from 'xlsx';
import type { CellValue, DataQualityIssue } from '@/types/dataset';
import { AppError } from '@/types/errors';
import { normalizeAndValidateHeaders, validateExcelBufferSignature } from '@/validators/fileValidator';
import type { ParsedTabularSheet } from './csvParser';

export interface ExcelParseOptions {
  readonly sheetName?: string;
  readonly maxRows?: number;
  readonly isCancelled?: () => boolean;
}

export interface ParsedExcelWorkbook {
  readonly sheetNames: readonly string[];
  readonly activeSheet: string;
  readonly sheet: ParsedTabularSheet;
}

const EXCEL_EPOCH_UTC_MS = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 86_400_000;

function normalizeExcelCell(value: unknown): CellValue {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  }
  return String(value);
}

/**
 * Converts an Excel serial date number (1900 date system) into an ISO-8601 date string.
 */
export function excelSerialToIsoDate(serial: number): string | null {
  if (!Number.isFinite(serial)) {
    return null;
  }
  const dt = new Date(EXCEL_EPOCH_UTC_MS + serial * MS_PER_DAY);
  return Number.isFinite(dt.getTime()) ? dt.toISOString() : null;
}

function isDateNumberFormat(format: string | number | undefined): boolean {
  if (typeof format !== 'string' || format.length === 0) {
    return false;
  }
  const stripped = format.replace(/\[[^\]]*\]/g, '').replace(/"[^"]*"/g, '');
  return /[yYdDmM]/.test(stripped) && !/^[0#.,%\s]+$/.test(stripped);
}

function getWorksheetCell(
  worksheet: XLSX.WorkSheet,
  row: number,
  col: number,
): XLSX.CellObject | undefined {
  const denseData = worksheet['!data'] as (XLSX.CellObject[] | undefined)[] | undefined;
  if (denseData) {
    return denseData[row]?.[col];
  }
  const denseRow = (worksheet as unknown as Record<number, XLSX.CellObject[] | undefined>)[row];
  if (Array.isArray(denseRow)) {
    return denseRow[col];
  }
  const ref = XLSX.utils.encode_cell({ r: row, c: col });
  return worksheet[ref] as XLSX.CellObject | undefined;
}

function inspectAndNormalizeMergedCells(
  worksheet: XLSX.WorkSheet,
  matrix: unknown[][],
  issues: DataQualityIssue[],
): void {
  const merges = worksheet['!merges'];
  if (!merges || merges.length === 0) {
    return;
  }

  for (const merge of merges) {
    const startRow = merge.s.r;
    const endRow = merge.e.r;
    const startCol = merge.s.c;
    const endCol = merge.e.c;

    const anchorValue = matrix[startRow]?.[startCol] ?? null;
    const rangeLabel = XLSX.utils.encode_range(merge);

    issues.push({
      rowIndex: startRow === 0 ? 0 : startRow,
      columnName: null,
      severity: 'warning',
      code: 'MERGED_CELLS',
      message: `Merged cell range ${rangeLabel} was expanded using its top-left value.`,
      suggestedAction: 'Unmerge cells in the source workbook for unambiguous tabular analysis.',
    });

    for (let r = startRow; r <= endRow; r += 1) {
      let rowArr = matrix[r];
      if (!rowArr) {
        rowArr = [];
        matrix[r] = rowArr;
      }
      for (let c = startCol; c <= endCol; c += 1) {
        if (r === startRow && c === startCol) {
          continue;
        }
        if (rowArr[c] === undefined || rowArr[c] === null || rowArr[c] === '') {
          rowArr[c] = anchorValue;
        }
      }
    }
  }
}

/**
 * Parses an Excel workbook ArrayBuffer inside a Web Worker.
 * Respects ARCHITECTURE.md guidance: dense mode, cached formula values only
 * (no formula execution), magic-byte validation, and merged-cell expansion.
 */
export function parseExcelBuffer(
  buffer: ArrayBuffer,
  options: ExcelParseOptions = {},
): ParsedExcelWorkbook {
  if (buffer.byteLength === 0) {
    throw new AppError('FILE_EMPTY', 'The selected Excel file is empty.');
  }

  if (options.isCancelled?.()) {
    throw new AppError('TASK_CANCELLED', 'Processing was cancelled.');
  }

  validateExcelBufferSignature(buffer, 'xlsx');

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, {
      type: 'array',
      cellDates: true,
      cellFormula: true,
      cellNF: true,
      dense: true,
    });
  } catch (err) {
    throw new AppError(
      'PARSE_FAILED',
      'Failed to parse Excel workbook.',
      err instanceof Error ? err.message : String(err),
    );
  }

  const sheetNames = workbook.SheetNames;
  const activeSheet =
    options.sheetName && sheetNames.includes(options.sheetName)
      ? options.sheetName
      : sheetNames[0];

  if (!activeSheet) {
    throw new AppError('PARSE_FAILED', 'The Excel workbook contains no sheets.');
  }

  const worksheet = workbook.Sheets[activeSheet];
  if (!worksheet) {
    throw new AppError('PARSE_FAILED', `Worksheet "${activeSheet}" could not be read.`);
  }

  const issues: DataQualityIssue[] = [];

  // Build dense row matrix preserving cached values & converting serial dates when needed
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: false,
  });

  const maxRows = options.maxRows ?? Number.POSITIVE_INFINITY;
  const matrix: unknown[][] = rawMatrix.map((row) => (Array.isArray(row) ? row.slice() : []));

  inspectAndNormalizeMergedCells(worksheet, matrix, issues);

  // Detect cached formula values & serial dates on non-Date numeric cells
  const rangeRef = worksheet['!ref'];
  let cachedFormulaCount = 0;
  if (rangeRef) {
    const decodedRange = XLSX.utils.decode_range(rangeRef);
    const colCount = Math.min(decodedRange.e.c + 1, 256);
    const rowLimit = Math.min(decodedRange.e.r + 1, matrix.length);
    for (let r = 0; r < rowLimit; r += 1) {
      for (let c = 0; c < colCount; c += 1) {
        const cell = getWorksheetCell(worksheet, r, c);
        if (!cell) continue;
        if (cell.f) {
          cachedFormulaCount += 1;
        }
        if (cell.t === 'n' && typeof cell.v === 'number' && isDateNumberFormat(cell.z)) {
          const iso = excelSerialToIsoDate(cell.v);
          const targetRow = matrix[r];
          if (iso && targetRow) {
            targetRow[c] = iso;
          }
        }
      }
    }
  }

  if (cachedFormulaCount > 0) {
    issues.push({
      rowIndex: null,
      columnName: null,
      severity: 'warning',
      code: 'CACHED_FORMULA_VALUE',
      message: `${cachedFormulaCount} formula cell(s) used their cached values without executing formulas.`,
      suggestedAction: 'Confirm cached values are up to date in Excel before relying on derived totals.',
    });
  }

  const firstRow = matrix[0];
  if (!firstRow || firstRow.length === 0) {
    throw new AppError('FILE_EMPTY', 'The selected worksheet contains no header row.');
  }

  const headerResult = normalizeAndValidateHeaders(
    firstRow.map((cell) => (cell === null || cell === undefined ? '' : String(cell))),
  );
  const headers = headerResult.headers;
  issues.push(...headerResult.issues);
  const columnCount = headers.length;

  const rows: CellValue[][] = [];
  for (let i = 1; i < matrix.length && rows.length < maxRows; i += 1) {
    if (options.isCancelled?.()) {
      throw new AppError('TASK_CANCELLED', 'Processing was cancelled.');
    }
    const sourceRow = matrix[i];
    if (!sourceRow) {
      continue;
    }
    const normalized: CellValue[] = new Array(columnCount);
    for (let c = 0; c < columnCount; c += 1) {
      normalized[c] = normalizeExcelCell(sourceRow[c]);
    }
    rows.push(normalized);
  }

  return {
    sheetNames,
    activeSheet,
    sheet: { headers, rows, issues },
  };
}
