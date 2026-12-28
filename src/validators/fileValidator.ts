import { AppError } from '@/types/errors';
import type { DataQualityIssue, SupportedFileFormat, TextEncoding } from '@/types/dataset';

export const MAX_FILE_SIZE_BYTES = 150 * 1024 * 1024; // 150 MB safe ceiling for mid-range devices
export const SUPPORTED_EXTENSIONS: readonly SupportedFileFormat[] = ['csv', 'tsv', 'xlsx', 'xls'];

export interface FileValidationInput {
  readonly name: string;
  readonly size: number;
  readonly type?: string;
}

export interface FileValidationResult {
  readonly format: SupportedFileFormat;
  readonly normalizedName: string;
}

export interface DecodedTextResult {
  readonly text: string;
  readonly encoding: TextEncoding;
  readonly hadBom: boolean;
  readonly issues: readonly DataQualityIssue[];
}

export interface NormalizedHeadersResult {
  readonly headers: string[];
  readonly issues: readonly DataQualityIssue[];
}

const ZIP_SIGNATURES: readonly (readonly number[])[] = [
  [0x50, 0x4b, 0x03, 0x04],
  [0x50, 0x4b, 0x05, 0x06],
  [0x50, 0x4b, 0x07, 0x08],
];

const OLE2_SIGNATURE: readonly number[] = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

function matchesSignature(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) {
    return false;
  }
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[i] !== signature[i]) {
      return false;
    }
  }
  return true;
}

export function extractExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) {
    return '';
  }
  return trimmed.slice(lastDot + 1).toLowerCase();
}

export function detectExcelMagicFormat(buffer: ArrayBuffer): 'xlsx' | 'xls' | null {
  const bytes = new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength));
  for (const sig of ZIP_SIGNATURES) {
    if (matchesSignature(bytes, sig)) {
      return 'xlsx';
    }
  }
  if (matchesSignature(bytes, OLE2_SIGNATURE)) {
    return 'xls';
  }
  return null;
}

export function validateExcelBufferSignature(buffer: ArrayBuffer, declaredFormat: 'xlsx' | 'xls'): void {
  if (buffer.byteLength === 0) {
    throw new AppError('FILE_EMPTY', 'The selected Excel file is empty.');
  }
  const detected = detectExcelMagicFormat(buffer);
  if (detected === null) {
    throw new AppError(
      'PARSE_FAILED',
      'File signature does not match a valid Excel workbook (.xlsx or .xls).',
      `declared=${declaredFormat}`,
    );
  }
}

export function validateInputFile(
  file: FileValidationInput,
  maxBytes: number = MAX_FILE_SIZE_BYTES,
): FileValidationResult {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new AppError('FILE_EMPTY', 'The selected file is empty.');
  }

  if (file.size > maxBytes) {
    throw new AppError(
      'FILE_TOO_LARGE',
      'The selected file exceeds the safe in-browser memory limit.',
      `size=${file.size}, max=${maxBytes}`,
    );
  }

  const ext = extractExtension(file.name);
  if (!SUPPORTED_EXTENSIONS.includes(ext as SupportedFileFormat)) {
    throw new AppError(
      'UNSUPPORTED_FORMAT',
      'Unsupported file format.',
      `extension=${ext || 'none'}`,
    );
  }

  return {
    format: ext as SupportedFileFormat,
    normalizedName: file.name.trim(),
  };
}

/**
 * Decodes a text ArrayBuffer as strict UTF-8 (stripping UTF-8 BOM if present),
 * falling back to Windows-1256 (Arabic legacy encoding) when invalid UTF-8 bytes are detected.
 */
export function decodeTextBuffer(
  buffer: ArrayBuffer,
  preferredEncoding?: TextEncoding,
): DecodedTextResult {
  if (buffer.byteLength === 0) {
    throw new AppError('FILE_EMPTY', 'The selected text file is empty.');
  }

  const bytes = new Uint8Array(buffer);
  const issues: DataQualityIssue[] = [];
  const hadBom =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;

  const payload = hadBom ? bytes.subarray(3) : bytes;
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

  if (preferredEncoding === 'windows-1256') {
    const win1256Decoder = new TextDecoder('windows-1256', { fatal: false });
    return { text: win1256Decoder.decode(payload), encoding: 'windows-1256', hadBom, issues };
  }

  if (preferredEncoding === 'utf-8') {
    const utf8Decoder = new TextDecoder('utf-8', { fatal: false });
    return { text: utf8Decoder.decode(payload), encoding: 'utf-8', hadBom, issues };
  }

  try {
    const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
    const text = utf8Decoder.decode(payload);
    return { text, encoding: 'utf-8', hadBom, issues };
  } catch {
    const win1256Decoder = new TextDecoder('windows-1256', { fatal: false });
    const text = win1256Decoder.decode(payload);
    issues.push({
      rowIndex: null,
      columnName: null,
      severity: 'warning',
      code: 'ENCODING_FALLBACK',
      message: 'Invalid UTF-8 byte sequence detected; decoded using Arabic Windows-1256 fallback.',
      suggestedAction: 'Verify Arabic characters look accurate and re-export as UTF-8 if needed.',
    });
    return { text, encoding: 'windows-1256', hadBom, issues };
  }
}

/**
 * Trims, fills missing names, and deduplicates headers while recording structured quality issues.
 */
export function normalizeAndValidateHeaders(rawHeaders: readonly string[]): NormalizedHeadersResult {
  const counts = new Map<string, number>();
  const issues: DataQualityIssue[] = [];

  const headers = rawHeaders.map((raw, index) => {
    const trimmed = raw.trim();
    const isTrimmed = raw !== trimmed && trimmed.length > 0;
    let base = trimmed;

    if (base.length === 0) {
      base = `column_${index + 1}`;
      issues.push({
        rowIndex: 0,
        columnName: base,
        severity: 'warning',
        code: 'MISSING_HEADER',
        message: `Column ${index + 1} had a missing header and was named "${base}".`,
        suggestedAction: 'Rename this column to a descriptive label before exporting or reporting.',
      });
    } else if (isTrimmed) {
      issues.push({
        rowIndex: 0,
        columnName: base,
        severity: 'warning',
        code: 'TRIMMED_HEADER',
        message: `Header "${base}" contained leading or trailing whitespace that was trimmed.`,
        suggestedAction: 'No action required; whitespace was cleaned automatically.',
      });
    }

    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    if (seen === 0) {
      return base;
    }

    const deduplicated = `${base}_${seen + 1}`;
    issues.push({
      rowIndex: 0,
      columnName: deduplicated,
      severity: 'warning',
      code: 'DUPLICATE_HEADER',
      message: `Duplicate column header "${base}" was renamed to "${deduplicated}".`,
      suggestedAction: 'Ensure every column header is unique to avoid ambiguous references.',
    });
    return deduplicated;
  });

  return { headers, issues };
}
