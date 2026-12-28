import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { excelSerialToIsoDate, parseExcelBuffer } from '@/parsers/excelParser';
import { AppError } from '@/types/errors';

function toArrayBuffer(input: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (input instanceof ArrayBuffer) {
    return input;
  }
  return input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength) as ArrayBuffer;
}

describe('excelParser', () => {
  it('supports multi-sheet selection and returns all sheetNames', () => {
    const wb = XLSX.utils.book_new();
    const sheet1 = XLSX.utils.aoa_to_sheet([
      ['Region', 'Sales'],
      ['North', 100],
    ]);
    const sheet2 = XLSX.utils.aoa_to_sheet([
      ['City', 'Revenue'],
      ['Riyadh', 2500],
      ['Cairo', 1800],
    ]);
    XLSX.utils.book_append_sheet(wb, sheet1, 'Summary');
    XLSX.utils.book_append_sheet(wb, sheet2, 'Details');

    const raw = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
    const buffer = toArrayBuffer(raw);

    const parsed = parseExcelBuffer(buffer, { sheetName: 'Details' });
    expect(parsed.sheetNames).toEqual(['Summary', 'Details']);
    expect(parsed.activeSheet).toBe('Details');
    expect(parsed.sheet.headers).toEqual(['City', 'Revenue']);
    expect(parsed.sheet.rows).toEqual([
      ['Riyadh', 2500],
      ['Cairo', 1800],
    ]);
  });

  it('expands merged cells and emits MERGED_CELLS warning', () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Department', 'Employee', 'Salary'],
      ['Engineering', 'Ali', 5000],
      [null, 'Sara', 5500],
    ]);
    ws['!merges'] = [{ s: { r: 1, c: 0 }, e: { r: 2, c: 0 } }];
    XLSX.utils.book_append_sheet(wb, ws, 'Staff');

    const raw = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
    const parsed = parseExcelBuffer(toArrayBuffer(raw));

    expect(parsed.sheet.rows).toEqual([
      ['Engineering', 'Ali', 5000],
      ['Engineering', 'Sara', 5500],
    ]);
    expect(parsed.sheet.issues?.some((i) => i.code === 'MERGED_CELLS')).toBe(true);
  });

  it('converts Excel serial dates cleanly to ISO strings', () => {
    // Excel serial 44927 corresponds to 2023-01-01
    expect(excelSerialToIsoDate(44927)).toBe('2023-01-01T00:00:00.000Z');
    expect(excelSerialToIsoDate(Number.NaN)).toBeNull();
  });

  it('uses cached formula values without executing formulas and emits warning', () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['A', 'B', 'Sum'],
      [10, 20, null],
    ]);
    ws['C2'] = { t: 'n', v: 30, f: 'A2+B2' };
    XLSX.utils.book_append_sheet(wb, ws, 'Calc');

    const raw = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
    const parsed = parseExcelBuffer(toArrayBuffer(raw));

    expect(parsed.sheet.rows).toEqual([[10, 20, 30]]);
    expect(parsed.sheet.issues?.some((i) => i.code === 'CACHED_FORMULA_VALUE')).toBe(true);
  });

  it('rejects empty and corrupted non-Excel buffers cleanly', () => {
    try {
      parseExcelBuffer(new ArrayBuffer(0));
      expect.fail('Expected FILE_EMPTY');
    } catch (err) {
      expect((err as AppError).code).toBe('FILE_EMPTY');
    }

    const garbage = new TextEncoder().encode('not a real excel file').buffer;
    try {
      parseExcelBuffer(garbage);
      expect.fail('Expected PARSE_FAILED');
    } catch (err) {
      expect((err as AppError).code).toBe('PARSE_FAILED');
    }
  });
});
