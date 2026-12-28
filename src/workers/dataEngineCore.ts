import { profileColumnWithIssues } from '@/engine/stats/profiler';
import { parseCsvText } from '@/parsers/csvParser';
import { parseExcelBuffer } from '@/parsers/excelParser';
import type {
  CellValue,
  ColumnProfile,
  ColumnSchema,
  DatasetPreview,
  TextEncoding,
} from '@/types/dataset';
import { AppError } from '@/types/errors';
import { decodeTextBuffer, validateInputFile } from '@/validators/fileValidator';
import { DataQualityCollector } from '@/validators/qualityReport';
import type { ParseFileRequest, WorkerResponse } from './protocol';

export interface ProcessFileCallbacks {
  readonly emit: (message: WorkerResponse) => void;
  readonly isCancelled: (requestId: string) => boolean;
  readonly clearCancelled: (requestId: string) => void;
}

/**
 * Pure worker ingestion pipeline extracted for direct unit & integration testing.
 * Handles validation, encoding fallback, CSV/Excel parsing, profiling, and DataQualityReport emission.
 */
export function executeParseFile(
  request: ParseFileRequest,
  callbacks: ProcessFileCallbacks,
): void {
  const {
    requestId,
    fileName,
    fileSizeBytes,
    buffer,
    sheetName,
    delimiter: requestedDelimiter,
    encoding: requestedEncoding,
    previewRowLimit,
  } = request;
  const startedAt = performance.now();
  const qualityCollector = new DataQualityCollector();

  const checkCancelled = (): boolean => callbacks.isCancelled(requestId);
  const throwIfCancelled = (): void => {
    if (checkCancelled()) {
      callbacks.clearCancelled(requestId);
      throw new AppError('TASK_CANCELLED', 'Processing was cancelled.');
    }
  };

  throwIfCancelled();

  const { format, normalizedName } = validateInputFile({
    name: fileName,
    size: fileSizeBytes,
  });

  callbacks.emit({ type: 'PROGRESS', requestId, stage: 'parsing', percent: 20 });

  let headers: readonly string[];
  let rows: readonly (readonly CellValue[])[];
  let activeSheet: string | undefined;
  let sheetNames: readonly string[] | undefined;
  let delimiter: string | undefined;
  let encoding: TextEncoding | undefined;

  if (format === 'csv' || format === 'tsv') {
    const decoded = decodeTextBuffer(buffer, requestedEncoding);
    encoding = decoded.encoding;
    qualityCollector.addMany(decoded.issues);

    const effectiveDelimiter = requestedDelimiter ?? (format === 'tsv' ? '\t' : undefined);
    const parsed = parseCsvText(decoded.text, {
      ...(effectiveDelimiter ? { delimiter: effectiveDelimiter } : {}),
      isCancelled: checkCancelled,
      onProgress: (rowsProcessed) => {
        callbacks.emit({
          type: 'PROGRESS',
          requestId,
          stage: 'parsing',
          percent: 55,
          rowsProcessed,
        });
      },
    });
    headers = parsed.headers;
    rows = parsed.rows;
    delimiter = parsed.delimiter;
    if (parsed.issues) {
      qualityCollector.addMany(parsed.issues);
    }
  } else {
    const workbook = parseExcelBuffer(buffer, {
      ...(sheetName !== undefined ? { sheetName } : {}),
      isCancelled: checkCancelled,
    });
    headers = workbook.sheet.headers;
    rows = workbook.sheet.rows;
    activeSheet = workbook.activeSheet;
    sheetNames = workbook.sheetNames;
    if (workbook.sheet.issues) {
      qualityCollector.addMany(workbook.sheet.issues);
    }
  }

  throwIfCancelled();

  callbacks.emit({
    type: 'PROGRESS',
    requestId,
    stage: 'profiling',
    percent: 80,
    rowsProcessed: rows.length,
  });

  const profiles: ColumnProfile[] = [];
  const schemas: ColumnSchema[] = [];

  for (let colIdx = 0; colIdx < headers.length; colIdx += 1) {
    throwIfCancelled();
    const name = headers[colIdx] ?? `column_${colIdx + 1}`;
    const columnValues: CellValue[] = new Array(rows.length);
    for (let rowIdx = 0; rowIdx < rows.length; rowIdx += 1) {
      columnValues[rowIdx] = rows[rowIdx]?.[colIdx] ?? null;
    }
    const { profile, issues } = profileColumnWithIssues(
      {
        id: `col_${colIdx}`,
        name,
        index: colIdx,
      },
      columnValues,
    );
    profiles.push(profile);
    schemas.push(profile.column);
    qualityCollector.addMany(issues);
  }

  const durationMs = Math.round(performance.now() - startedAt);
  const preview: DatasetPreview = {
    metadata: {
      id: requestId,
      fileName: normalizedName,
      format,
      fileSizeBytes,
      rowCount: rows.length,
      columnCount: schemas.length,
      ...(activeSheet !== undefined ? { sheetName: activeSheet } : {}),
      ...(sheetNames !== undefined ? { sheetNames } : {}),
      ...(delimiter !== undefined ? { delimiter } : {}),
      ...(encoding !== undefined ? { encoding } : {}),
      parsedAtIso: new Date().toISOString(),
      durationMs,
    },
    columns: schemas,
    rows: rows.slice(0, previewRowLimit),
    profiles,
    qualityReport: qualityCollector.build(),
  };

  callbacks.emit({
    type: 'PROGRESS',
    requestId,
    stage: 'profiling',
    percent: 100,
    rowsProcessed: rows.length,
  });
  callbacks.emit({ type: 'PARSE_RESULT', requestId, preview });
}
