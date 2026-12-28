import type { CellValue, ColumnType } from '@/types/dataset';

const ISO_DATE_PATTERN =
  /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;
const YMD_SLASH_PATTERN = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/;
const DMY_SLASH_OR_DASH_PATTERN = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/;

const STRICT_NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const GROUPED_NUMBER_PATTERN = /^[+-]?(?:\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;

const CURRENCY_TOKEN_PATTERN = /(?:^|\s)(?:USD|EUR|GBP|SAR|AED|EGP|KWD|QAR|BHD|OMR|JOD|ر\.س|د\.إ|ج\.م)(?=\s|$)|[$€£¥﷼]/gi;

const MISSING_SENTINELS = new Set([
  '',
  'n/a',
  'na',
  'null',
  'none',
  'nil',
  'nan',
  '-',
  '--',
  '—',
]);

export interface ColumnInferenceDiagnostics {
  readonly inferredType: ColumnType;
  readonly nonMissingCount: number;
  readonly sentinelMissingCount: number;
  readonly numericCount: number;
  readonly integerCount: number;
  readonly booleanCount: number;
  readonly dateCount: number;
  readonly stringCount: number;
  readonly isMixedType: boolean;
}

export function isSentinelMissingString(value: string): boolean {
  return MISSING_SENTINELS.has(value.trim().toLowerCase());
}

/**
 * Strips common currency symbols/codes, whitespace, and accounting parentheses
 * to normalize formatted numeric values like "$1,250.50", "(420.00)", or "1,500 ر.س".
 */
function stripCurrencyAndGrouping(raw: string): { normalized: string; negative: boolean } | null {
  let s = raw.trim();
  if (s.length === 0 || isSentinelMissingString(s)) {
    return null;
  }

  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }

  const stripped = s.replace(CURRENCY_TOKEN_PATTERN, ' ').replace(/\s+/g, '');
  if (stripped.length === 0) {
    return null;
  }

  if (GROUPED_NUMBER_PATTERN.test(stripped)) {
    return { normalized: stripped.replace(/,/g, ''), negative };
  }
  if (STRICT_NUMBER_PATTERN.test(stripped)) {
    return { normalized: stripped, negative };
  }
  return null;
}

export function parseNumericCandidate(value: CellValue): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || isSentinelMissingString(trimmed)) {
    return null;
  }

  if (STRICT_NUMBER_PATTERN.test(trimmed)) {
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }

  const cleaned = stripCurrencyAndGrouping(trimmed);
  if (!cleaned) {
    return null;
  }
  const parsed = Number(cleaned.normalized);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return cleaned.negative ? -Math.abs(parsed) : parsed;
}

export function isBooleanCandidate(value: CellValue): boolean {
  if (typeof value === 'boolean') {
    return true;
  }
  if (typeof value !== 'string') {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === 'true' || normalized === 'false';
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function isDateCandidate(value: CellValue): boolean {
  if (typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  if (ISO_DATE_PATTERN.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed);
  }

  const ymd = YMD_SLASH_PATTERN.exec(trimmed);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    return isValidCalendarDate(year, month, day);
  }

  const dmy = DMY_SLASH_OR_DASH_PATTERN.exec(trimmed);
  if (dmy) {
    const first = Number(dmy[1]);
    const second = Number(dmy[2]);
    const year = Number(dmy[3]);
    // Accept DD/MM/YYYY or MM/DD/YYYY as valid date candidates
    return isValidCalendarDate(year, second, first) || isValidCalendarDate(year, first, second);
  }

  return false;
}

export function isMissingCell(value: CellValue): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (typeof value === 'string') {
    return isSentinelMissingString(value);
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return true;
  }
  return false;
}

export function analyzeColumnType(values: readonly CellValue[]): ColumnInferenceDiagnostics {
  let nonMissingCount = 0;
  let sentinelMissingCount = 0;
  let numericCount = 0;
  let integerCount = 0;
  let booleanCount = 0;
  let dateCount = 0;
  let stringCount = 0;

  for (let i = 0; i < values.length; i += 1) {
    const cell = values[i] ?? null;
    if (typeof cell === 'string' && cell.trim().length > 0 && isSentinelMissingString(cell)) {
      sentinelMissingCount += 1;
      continue;
    }
    if (isMissingCell(cell)) {
      continue;
    }

    nonMissingCount += 1;

    if (isBooleanCandidate(cell)) {
      booleanCount += 1;
      continue;
    }

    const num = parseNumericCandidate(cell);
    if (num !== null) {
      numericCount += 1;
      if (Number.isInteger(num)) {
        integerCount += 1;
      }
      continue;
    }

    if (isDateCandidate(cell)) {
      dateCount += 1;
      continue;
    }

    stringCount += 1;
  }

  if (nonMissingCount === 0) {
    return {
      inferredType: 'empty',
      nonMissingCount,
      sentinelMissingCount,
      numericCount,
      integerCount,
      booleanCount,
      dateCount,
      stringCount,
      isMixedType: false,
    };
  }

  if (booleanCount === nonMissingCount) {
    return {
      inferredType: 'boolean',
      nonMissingCount,
      sentinelMissingCount,
      numericCount,
      integerCount,
      booleanCount,
      dateCount,
      stringCount,
      isMixedType: false,
    };
  }

  if (numericCount === nonMissingCount) {
    return {
      inferredType: integerCount === nonMissingCount ? 'integer' : 'number',
      nonMissingCount,
      sentinelMissingCount,
      numericCount,
      integerCount,
      booleanCount,
      dateCount,
      stringCount,
      isMixedType: false,
    };
  }

  if (dateCount === nonMissingCount) {
    return {
      inferredType: 'date',
      nonMissingCount,
      sentinelMissingCount,
      numericCount,
      integerCount,
      booleanCount,
      dateCount,
      stringCount,
      isMixedType: false,
    };
  }

  const kindsPresent =
    (numericCount > 0 ? 1 : 0) +
    (booleanCount > 0 ? 1 : 0) +
    (dateCount > 0 ? 1 : 0) +
    (stringCount > 0 ? 1 : 0);

  return {
    inferredType: 'string',
    nonMissingCount,
    sentinelMissingCount,
    numericCount,
    integerCount,
    booleanCount,
    dateCount,
    stringCount,
    isMixedType: kindsPresent > 1,
  };
}

export function inferColumnType(values: readonly CellValue[]): ColumnType {
  return analyzeColumnType(values).inferredType;
}
