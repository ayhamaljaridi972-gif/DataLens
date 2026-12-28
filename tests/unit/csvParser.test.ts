import { describe, expect, it, vi } from 'vitest';
import { deduplicateHeaders, detectCsvDelimiter, parseCsvText } from '@/parsers/csvParser';
import { AppError } from '@/types/errors';

describe('csvParser', () => {
  it('strips UTF-8 BOM, handles CRLF, quoted commas, and Arabic UTF-8 text', () => {
    const csv = '\uFEFFالاسم,City,Score\r\nأحمد,"Riyadh, SA",95\r\nسارة,"Cairo, EG",88.5\r\n';
    const parsed = parseCsvText(csv);

    expect(parsed.delimiter).toBe(',');
    expect(parsed.headers).toEqual(['الاسم', 'City', 'Score']);
    expect(parsed.rows).toEqual([
      ['أحمد', 'Riyadh, SA', '95'],
      ['سارة', 'Cairo, EG', '88.5'],
    ]);
    expect(parsed.issues?.some((i) => i.code === 'BOM_STRIPPED')).toBe(true);
  });

  it('auto-detects semicolon delimiter and preserves quoted multiline fields', () => {
    const csv = 'المنتج;الوصف;السعر\nدفتر;"سطر أول\nسطر ثاني";12.50\nقلم;"أزرق; حبر";3.25';
    expect(detectCsvDelimiter(csv)).toBe(';');

    const parsed = parseCsvText(csv);
    expect(parsed.delimiter).toBe(';');
    expect(parsed.headers).toEqual(['المنتج', 'الوصف', 'السعر']);
    expect(parsed.rows).toEqual([
      ['دفتر', 'سطر أول\nسطر ثاني', '12.50'],
      ['قلم', 'أزرق; حبر', '3.25'],
    ]);
  });

  it('deduplicates repeated and blank column headers', () => {
    expect(deduplicateHeaders(['Amount', '', 'Amount', 'Amount'])).toEqual([
      'Amount',
      'column_2',
      'Amount_2',
      'Amount_3',
    ]);
  });

  it('emits RAGGED_ROW warnings and pads/truncates cells safely', () => {
    const csv = 'a,b,c\n1,2\n1,2,3,4';
    const parsed = parseCsvText(csv);

    expect(parsed.rows).toEqual([
      ['1', '2', null],
      ['1', '2', '3'],
    ]);
    const ragged = parsed.issues?.filter((i) => i.code === 'RAGGED_ROW') ?? [];
    expect(ragged).toHaveLength(2);
  });

  it('throws FILE_EMPTY on whitespace-only input', () => {
    try {
      parseCsvText('   \r\n  ');
      expect.fail('Expected FILE_EMPTY');
    } catch (err) {
      expect((err as AppError).code).toBe('FILE_EMPTY');
    }
  });

  it('respects maxRows limit, emits progress, and supports cancellation', () => {
    const lines = ['id,value'];
    for (let i = 1; i <= 50; i += 1) {
      lines.push(`${i},${i * 10}`);
    }
    const onProgress = vi.fn();
    const limited = parseCsvText(lines.join('\n'), {
      maxRows: 10,
      progressInterval: 5,
      onProgress,
    });
    expect(limited.rows).toHaveLength(10);
    expect(onProgress).toHaveBeenCalled();

    let count = 0;
    try {
      parseCsvText(lines.join('\n'), {
        isCancelled: () => {
          count += 1;
          return count > 5;
        },
      });
      expect.fail('Expected TASK_CANCELLED');
    } catch (err) {
      expect((err as AppError).code).toBe('TASK_CANCELLED');
    }
  });
});
