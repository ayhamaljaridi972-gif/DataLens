import { describe, expect, it } from 'vitest';
import {
  analyzeColumnType,
  inferColumnType,
  parseNumericCandidate,
} from '@/validators/columnInference';

describe('columnInference', () => {
  it('detects empty columns including missing sentinels', () => {
    expect(inferColumnType([null, '', '   ', 'N/A', '-', 'null'])).toBe('empty');
  });

  it('detects integer and floating-point columns', () => {
    expect(inferColumnType(['1', '2', '3', null])).toBe('integer');
    expect(inferColumnType(['1', '2.5', '-3.14', '1e-2'])).toBe('number');
  });

  it('parses currency symbols, grouped numbers, accounting negatives, and sentinels', () => {
    expect(parseNumericCandidate('$1,250.50')).toBeCloseTo(1250.5, 6);
    expect(parseNumericCandidate('(420.00)')).toBeCloseTo(-420, 6);
    expect(parseNumericCandidate('1,200')).toBe(1200);
    expect(parseNumericCandidate('1,500 ر.س')).toBe(1500);
    expect(parseNumericCandidate('N/A')).toBeNull();
    expect(parseNumericCandidate('-')).toBeNull();
    expect(inferColumnType(['$1,200', '$3,400', 'N/A', '-'])).toBe('integer');
  });

  it('detects boolean and ISO / slash date columns', () => {
    expect(inferColumnType(['true', 'false', 'TRUE', null])).toBe('boolean');
    expect(inferColumnType(['2025-01-01', '2025-12-31T10:30:00Z'])).toBe('date');
    expect(inferColumnType(['28/12/2026', '01/05/2025', '2024/03/15'])).toBe('date');
  });

  it('flags mixed types and rejects non-numeric strings like hex or Infinity', () => {
    const diag = analyzeColumnType(['123', 'abc', 'N/A']);
    expect(diag.inferredType).toBe('string');
    expect(diag.isMixedType).toBe(true);
    expect(diag.sentinelMissingCount).toBe(1);
    expect(parseNumericCandidate('0x10')).toBeNull();
    expect(parseNumericCandidate(Number.POSITIVE_INFINITY)).toBeNull();
  });
});
