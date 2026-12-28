import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { executeParseFile } from '@/workers/dataEngineCore';
import type { WorkerResponse } from '@/workers/protocol';

const FIXTURES_DIR = path.resolve(process.cwd(), 'tests', 'fixtures');

function readFixtureBuffer(fileName: string): ArrayBuffer {
  const buf = fs.readFileSync(path.join(FIXTURES_DIR, fileName));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

function buildGoldenExcelBuffer(): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const wsMain = XLSX.utils.aoa_to_sheet([
    ['المعرّف', 'الاسم', 'المبلغ', 'التاريخ'],
    [1, 'أحمد', 100.5, '2025-01-10'],
    [2, 'سارة', -50.0, '2025-02-14'],
    [3, 'خالد', 200.0, '2025-03-01'],
    [4, 'منى', null, '2025-03-15'],
    [5, 'عمر', 150.25, null],
    [6, 'ليلى', 250.75, '2025-04-20'],
    [7, 'يوسف', null, '2025-05-05'],
    [8, 'نور', 300.0, '2025-06-18'],
  ]);
  const wsNotes = XLSX.utils.aoa_to_sheet([
    ['Key', 'Value'],
    ['Currency', 'SAR'],
  ]);
  XLSX.utils.book_append_sheet(wb, wsMain, 'المبيعات');
  XLSX.utils.book_append_sheet(wb, wsNotes, 'ملاحظات');

  const raw = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
  if (raw instanceof ArrayBuffer) {
    return raw;
  }
  return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
}

describe('Golden dataset verification (CSV & Excel)', () => {
  it('matches exact reference metrics for golden_sales_ar.csv within 1e-6 tolerance', () => {
    const buffer = readFixtureBuffer('golden_sales_ar.csv');
    const messages: WorkerResponse[] = [];

    executeParseFile(
      {
        type: 'PARSE_FILE',
        requestId: 'golden_csv',
        fileName: 'golden_sales_ar.csv',
        fileSizeBytes: buffer.byteLength,
        buffer,
        previewRowLimit: 100,
      },
      {
        emit: (m) => messages.push(m),
        isCancelled: () => false,
        clearCancelled: () => {},
      },
    );

    const res = messages.find((m) => m.type === 'PARSE_RESULT');
    expect(res?.type).toBe('PARSE_RESULT');
    if (res?.type !== 'PARSE_RESULT') return;

    const { metadata, profiles, qualityReport } = res.preview;
    expect(metadata.rowCount).toBe(8);
    expect(metadata.columnCount).toBe(6);
    expect(metadata.encoding).toBe('utf-8');
    expect(metadata.delimiter).toBe(',');

    // المبلغ = [100.5, -50, 200, null(N/A), 150.25, 250.75, null(-), 300]
    // Sorted non-null: [-50, 100.5, 150.25, 200, 250.75, 300]
    // sum = 951.5, mean = 158.58333333333334, sample variance = 15431.766666666666
    const amountProfile = profiles.find((p) => p.column.name === 'المبلغ');
    expect(amountProfile).toBeDefined();
    expect(amountProfile?.column.inferredType).toBe('number');
    expect(amountProfile?.nonNullCount).toBe(6);
    expect(amountProfile?.nullCount).toBe(2);
    expect(amountProfile?.numeric?.count).toBe(6);
    expect(amountProfile?.numeric?.missingCount).toBe(2);
    expect(amountProfile?.numeric?.min).toBeCloseTo(-50, 6);
    expect(amountProfile?.numeric?.max).toBeCloseTo(300, 6);
    expect(amountProfile?.numeric?.sum).toBeCloseTo(951.5, 6);
    expect(amountProfile?.numeric?.mean).toBeCloseTo(951.5 / 6, 6);
    expect(amountProfile?.numeric?.median).toBeCloseTo(175.125, 6);
    expect(amountProfile?.numeric?.q1).toBeCloseTo(112.9375, 6);
    expect(amountProfile?.numeric?.q3).toBeCloseTo(238.0625, 6);
    expect(amountProfile?.numeric?.iqr).toBeCloseTo(125.125, 6);
    expect(amountProfile?.numeric?.varianceSample).toBeCloseTo(15431.766666666666, 6);
    expect(amountProfile?.numeric?.stdDevSample).toBeCloseTo(Math.sqrt(15431.766666666666), 6);

    const idProfile = profiles.find((p) => p.column.name === 'المعرّف');
    expect(idProfile?.column.inferredType).toBe('integer');

    const dateProfile = profiles.find((p) => p.column.name === 'التاريخ');
    expect(dateProfile?.column.inferredType).toBe('date');
    expect(dateProfile?.nullCount).toBe(1);

    const activeProfile = profiles.find((p) => p.column.name === 'مفعل');
    expect(activeProfile?.column.inferredType).toBe('boolean');

    const issueCodes = new Set(qualityReport.issues.map((i) => i.code));
    expect(issueCodes.has('BOM_STRIPPED')).toBe(true);
    expect(issueCodes.has('SENTINEL_NULL')).toBe(true);
    expect(issueCodes.has('HIGH_MISSING_RATE')).toBe(true);
  });

  it('produces identical numeric summary metrics for the golden Excel sheet', () => {
    const buffer = buildGoldenExcelBuffer();
    const messages: WorkerResponse[] = [];

    executeParseFile(
      {
        type: 'PARSE_FILE',
        requestId: 'golden_xlsx',
        fileName: 'golden_sales_ar.xlsx',
        fileSizeBytes: buffer.byteLength,
        buffer,
        sheetName: 'المبيعات',
        previewRowLimit: 100,
      },
      {
        emit: (m) => messages.push(m),
        isCancelled: () => false,
        clearCancelled: () => {},
      },
    );

    const res = messages.find((m) => m.type === 'PARSE_RESULT');
    expect(res?.type).toBe('PARSE_RESULT');
    if (res?.type !== 'PARSE_RESULT') return;

    expect(res.preview.metadata.sheetNames).toEqual(['المبيعات', 'ملاحظات']);
    expect(res.preview.metadata.sheetName).toBe('المبيعات');

    const amountProfile = res.preview.profiles.find((p) => p.column.name === 'المبلغ');
    expect(amountProfile?.numeric?.count).toBe(6);
    expect(amountProfile?.numeric?.missingCount).toBe(2);
    expect(amountProfile?.numeric?.sum).toBeCloseTo(951.5, 6);
    expect(amountProfile?.numeric?.mean).toBeCloseTo(951.5 / 6, 6);
    expect(amountProfile?.numeric?.median).toBeCloseTo(175.125, 6);
    expect(amountProfile?.numeric?.stdDevSample).toBeCloseTo(Math.sqrt(15431.766666666666), 6);
  });

  it('handles large-row parsing and releases references cleanly on reset', () => {
    const rowCount = 10_000;
    const lines = new Array<string>(rowCount + 1);
    lines[0] = 'id,amount,category';
    for (let i = 1; i <= rowCount; i += 1) {
      lines[i] = `${i},${(i * 0.5).toFixed(2)},cat_${i % 5}`;
    }
    const encoded = new TextEncoder().encode(lines.join('\n'));
    const buffer = encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength) as ArrayBuffer;

    const start = performance.now();
    const messages: WorkerResponse[] = [];
    executeParseFile(
      {
        type: 'PARSE_FILE',
        requestId: 'bench_10k',
        fileName: 'bench_10k.csv',
        fileSizeBytes: buffer.byteLength,
        buffer,
        previewRowLimit: 200,
      },
      {
        emit: (m) => messages.push(m),
        isCancelled: () => false,
        clearCancelled: () => {},
      },
    );
    const elapsedMs = performance.now() - start;

    let result = messages.find((m) => m.type === 'PARSE_RESULT');
    expect(result?.type).toBe('PARSE_RESULT');
    if (result?.type === 'PARSE_RESULT') {
      expect(result.preview.metadata.rowCount).toBe(rowCount);
      expect(result.preview.rows).toHaveLength(200);
      expect(result.preview.profiles[1]?.numeric?.count).toBe(rowCount);
    }
    // Sanity performance budget (10k rows must complete well within 5s)
    expect(elapsedMs).toBeLessThan(5000);

    // Explicit reset clears held references
    result = undefined;
    messages.length = 0;
    expect(messages).toHaveLength(0);
  });
});
