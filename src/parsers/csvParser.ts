import Papa from 'papaparse';
import type { CellValue, DataQualityIssue } from '@/types/dataset';
import { AppError } from '@/types/errors';
import { normalizeAndValidateHeaders } from '@/validators/fileValidator';

export interface ParsedTabularSheet {
  readonly headers: readonly string[];
  readonly rows: readonly (readonly CellValue[])[];
  readonly delimiter?: string;
  readonly issues?: readonly DataQualityIssue[];
}

export interface CsvParseOptions {
  readonly delimiter?: string;
  readonly maxRows?: number;
  readonly progressInterval?: number;
  readonly onProgress?: (rowsParsed: number) => void;
  readonly isCancelled?: () => boolean;
}

const CANDIDATE_DELIMITERS = [',', ';', '\t'] as const;

function stripUtf8Bom(input: string): { text: string; hadBom: boolean } {
  if (input.charCodeAt(0) === 0xfeff) {
    return { text: input.slice(1), hadBom: true };
  }
  return { text: input, hadBom: false };
}

/**
 * Counts delimiter occurrences outside double-quoted segments on a sample line.
 */
function countOutsideQuotes(line: string, delimiter: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === delimiter) {
      count += 1;
    }
  }
  return count;
}

/**
 * Auto-detects the most likely CSV delimiter among comma, semicolon, and tab
 * using header + up to 5 non-empty sample lines.
 */
export function detectCsvDelimiter(text: string): ',' | ';' | '\t' {
  const sampleLines: string[] = [];
  const rawLines = text.split(/\r?\n/);
  for (let i = 0; i < rawLines.length && sampleLines.length < 6; i += 1) {
    const line = rawLines[i];
    if (line && line.trim().length > 0) {
      sampleLines.push(line);
    }
  }

  if (sampleLines.length === 0) {
    return ',';
  }

  let bestDelimiter: ',' | ';' | '\t' = ',';
  let bestScore = 0;

  for (const delimiter of CANDIDATE_DELIMITERS) {
    const headerCount = countOutsideQuotes(sampleLines[0] ?? '', delimiter);
    if (headerCount === 0) {
      continue;
    }
    let consistentLines = 0;
    let totalCount = headerCount;
    for (let i = 1; i < sampleLines.length; i += 1) {
      const c = countOutsideQuotes(sampleLines[i] ?? '', delimiter);
      totalCount += c;
      if (c === headerCount) {
        consistentLines += 1;
      }
    }
    // Favor delimiters that appear consistently across lines, then higher raw count
    const score = consistentLines * 100 + totalCount;
    if (score > bestScore) {
      bestScore = score;
      bestDelimiter = delimiter;
    }
  }

  return bestDelimiter;
}

export function deduplicateHeaders(rawHeaders: readonly string[]): string[] {
  return normalizeAndValidateHeaders(rawHeaders).headers;
}

/**
 * Parses CSV/TSV text using PapaParse streaming step mode so large files
 * do not allocate an intermediate raw row matrix before normalization.
 * Runs cleanly inside Web Workers (zero DOM dependency).
 */
export function parseCsvText(
  rawText: string,
  options: CsvParseOptions = {},
): ParsedTabularSheet {
  const { text: cleaned, hadBom } = stripUtf8Bom(rawText);
  if (cleaned.trim().length === 0) {
    throw new AppError('FILE_EMPTY', 'The selected CSV file contains no data.');
  }

  const issues: DataQualityIssue[] = [];
  if (hadBom) {
    issues.push({
      rowIndex: null,
      columnName: null,
      severity: 'warning',
      code: 'BOM_STRIPPED',
      message: 'UTF-8 byte order mark (BOM) was detected and stripped.',
      suggestedAction: 'No action required; export as UTF-8 without BOM for cleanest interoperability.',
    });
  }

  const delimiter =
    options.delimiter && options.delimiter.length > 0
      ? options.delimiter
      : detectCsvDelimiter(cleaned);

  const maxRows = options.maxRows ?? Number.POSITIVE_INFINITY;
  const progressInterval = options.progressInterval ?? 1000;

  const state: { headers: string[] | null } = { headers: null };
  let columnCount = 0;
  let cancelled = false;
  let lastProgressRow = 0;
  let parseErrors = 0;
  let raggedWarnings = 0;
  const rows: CellValue[][] = [];

  Papa.parse<string[]>(cleaned, {
    delimiter,
    skipEmptyLines: 'greedy',
    dynamicTyping: false,
    worker: false,
    step: (stepResult, parser) => {
      if (options.isCancelled?.()) {
        cancelled = true;
        parser.abort();
        return;
      }

      if (stepResult.errors.length > 0) {
        for (const err of stepResult.errors) {
          parseErrors += 1;
          if (parseErrors <= 50) {
            issues.push({
              rowIndex: state.headers ? rows.length + 1 : 0,
              columnName: null,
              severity: 'warning',
              code: 'PARSE_WARNING',
              message: err.message || 'CSV row parsing warning.',
              suggestedAction: 'Inspect quoting or delimiter formatting around this row.',
            });
          }
        }
      }

      const sourceRow = stepResult.data;
      if (!sourceRow || sourceRow.length === 0) {
        return;
      }

      if (state.headers === null) {
        const normalizedHeaders = normalizeAndValidateHeaders(
          sourceRow.map((cell) => String(cell ?? '')),
        );
        state.headers = normalizedHeaders.headers;
        columnCount = state.headers.length;
        issues.push(...normalizedHeaders.issues);
        return;
      }

      if (rows.length >= maxRows) {
        parser.abort();
        return;
      }

      if (sourceRow.length !== columnCount) {
        raggedWarnings += 1;
        if (raggedWarnings <= 50) {
          issues.push({
            rowIndex: rows.length + 1,
            columnName: null,
            severity: 'warning',
            code: 'RAGGED_ROW',
            message: `Expected ${columnCount} columns but found ${sourceRow.length}.`,
            suggestedAction:
              sourceRow.length < columnCount
                ? 'Missing trailing cells were padded with null.'
                : 'Extra trailing cells beyond header count were truncated.',
          });
        }
      }

      const normalized: CellValue[] = new Array(columnCount);
      for (let c = 0; c < columnCount; c += 1) {
        const value = sourceRow[c];
        normalized[c] = value === undefined || value === '' ? null : value;
      }
      rows.push(normalized);

      if (options.onProgress && rows.length - lastProgressRow >= progressInterval) {
        lastProgressRow = rows.length;
        options.onProgress(rows.length);
      }
    },
  });

  if (cancelled) {
    throw new AppError('TASK_CANCELLED', 'Processing was cancelled.');
  }

  const finalHeaders = state.headers;
  if (finalHeaders === null || finalHeaders.length === 0) {
    throw new AppError('FILE_EMPTY', 'The selected CSV file contains no header row.');
  }

  if (options.onProgress && rows.length !== lastProgressRow) {
    options.onProgress(rows.length);
  }

  return {
    headers: finalHeaders,
    rows,
    delimiter,
    issues,
  };
}
