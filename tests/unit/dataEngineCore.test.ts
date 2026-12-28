import { describe, expect, it } from 'vitest';
import { AppError } from '@/types/errors';
import { decodeTextBuffer } from '@/validators/fileValidator';
import { executeParseFile } from '@/workers/dataEngineCore';
import type { WorkerResponse } from '@/workers/protocol';

function encodeUtf8(text: string): ArrayBuffer {
  const bytes = new TextEncoder().encode(text);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('dataEngineCore & encoding fallback', () => {
  it('falls back to Windows-1256 when invalid UTF-8 Arabic bytes are provided', () => {
    // Windows-1256 bytes for "مرحبا" (م=0xE3, ر=0xD1, ح=0xCD, ب=0xC8, ا=0xC7)
    const win1256Bytes = new Uint8Array([0xe3, 0xd1, 0xcd, 0xc8, 0xc7]);
    const decoded = decodeTextBuffer(win1256Bytes.buffer);

    expect(decoded.encoding).toBe('windows-1256');
    expect(decoded.text).toBe('مرحبا');
    expect(decoded.issues.some((i) => i.code === 'ENCODING_FALLBACK')).toBe(true);
  });

  it('processes Arabic semicolon CSV and emits a structured DataQualityReport', () => {
    const csv =
      '\uFEFFالاسم; السعر ;السعر;;الحالة\n' +
      'أحمد;$1,200.50;100;;ok\n' +
      'سارة;N/A;200;;ok\n';
    const buffer = encodeUtf8(csv);
    const messages: WorkerResponse[] = [];

    executeParseFile(
      {
        type: 'PARSE_FILE',
        requestId: 'req_arabic_1',
        fileName: 'arabic.csv',
        fileSizeBytes: buffer.byteLength,
        buffer,
        previewRowLimit: 50,
      },
      {
        emit: (m) => messages.push(m),
        isCancelled: () => false,
        clearCancelled: () => {},
      },
    );

    const result = messages.find((m) => m.type === 'PARSE_RESULT');
    expect(result).toBeDefined();
    if (!result || result.type !== 'PARSE_RESULT') return;

    expect(result.preview.metadata.delimiter).toBe(';');
    expect(result.preview.metadata.encoding).toBe('utf-8');
    expect(result.preview.metadata.rowCount).toBe(2);
    expect(result.preview.columns.map((c) => c.name)).toEqual([
      'الاسم',
      'السعر',
      'السعر_2',
      'column_4',
      'الحالة',
    ]);

    const codes = new Set(result.preview.qualityReport.issues.map((i) => i.code));
    expect(codes.has('BOM_STRIPPED')).toBe(true);
    expect(codes.has('TRIMMED_HEADER')).toBe(true);
    expect(codes.has('DUPLICATE_HEADER')).toBe(true);
    expect(codes.has('MISSING_HEADER')).toBe(true);
    expect(codes.has('SENTINEL_NULL')).toBe(true);
    expect(codes.has('EMPTY_COLUMN')).toBe(true);
  });

  it('streams a large CSV dataset with progress events and bounded preview rows', () => {
    const lines = ['id,amount'];
    for (let i = 1; i <= 3500; i += 1) {
      lines.push(`${i},${(i * 1.25).toFixed(2)}`);
    }
    const buffer = encodeUtf8(lines.join('\n'));
    const messages: WorkerResponse[] = [];

    executeParseFile(
      {
        type: 'PARSE_FILE',
        requestId: 'req_large',
        fileName: 'large.csv',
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

    const progressEvents = messages.filter((m) => m.type === 'PROGRESS');
    expect(progressEvents.length).toBeGreaterThanOrEqual(4);

    const result = messages.find((m) => m.type === 'PARSE_RESULT');
    expect(result?.type).toBe('PARSE_RESULT');
    if (result?.type === 'PARSE_RESULT') {
      expect(result.preview.metadata.rowCount).toBe(3500);
      expect(result.preview.rows).toHaveLength(100);
      expect(result.preview.profiles[1]?.numeric?.count).toBe(3500);
    }
  });

  it('aborts promptly with TASK_CANCELLED when a request is cancelled', () => {
    const buffer = encodeUtf8('a,b\n1,2\n3,4');
    try {
      executeParseFile(
        {
          type: 'PARSE_FILE',
          requestId: 'req_cancel',
          fileName: 'data.csv',
          fileSizeBytes: buffer.byteLength,
          buffer,
          previewRowLimit: 10,
        },
        {
          emit: () => {},
          isCancelled: () => true,
          clearCancelled: () => {},
        },
      );
      expect.fail('Expected TASK_CANCELLED');
    } catch (err) {
      expect((err as AppError).code).toBe('TASK_CANCELLED');
    }
  });
});
