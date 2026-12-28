import { describe, expect, it } from 'vitest';
import { extractExtension, validateInputFile } from '@/validators/fileValidator';
import { AppError } from '@/types/errors';

describe('fileValidator', () => {
  it('extracts lowercase extensions safely', () => {
    expect(extractExtension('report.CSV')).toBe('csv');
    expect(extractExtension('my.sales.xlsx')).toBe('xlsx');
    expect(extractExtension('noext')).toBe('');
    expect(extractExtension('.hidden')).toBe('');
  });

  it('rejects empty files with FILE_EMPTY', () => {
    expect(() => validateInputFile({ name: 'data.csv', size: 0 })).toThrowError(AppError);
    try {
      validateInputFile({ name: 'data.csv', size: 0 });
    } catch (err) {
      expect((err as AppError).code).toBe('FILE_EMPTY');
    }
  });

  it('rejects oversized files with FILE_TOO_LARGE', () => {
    try {
      validateInputFile({ name: 'data.csv', size: 1024 }, 512);
      expect.fail('Expected FILE_TOO_LARGE');
    } catch (err) {
      expect((err as AppError).code).toBe('FILE_TOO_LARGE');
    }
  });

  it('rejects unsupported extensions with UNSUPPORTED_FORMAT', () => {
    try {
      validateInputFile({ name: 'archive.zip', size: 1024 });
      expect.fail('Expected UNSUPPORTED_FORMAT');
    } catch (err) {
      expect((err as AppError).code).toBe('UNSUPPORTED_FORMAT');
    }
  });

  it('accepts valid supported formats', () => {
    expect(validateInputFile({ name: ' sales.XLSX ', size: 2048 })).toEqual({
      format: 'xlsx',
      normalizedName: 'sales.XLSX',
    });
  });
});
