import { z } from 'zod';
import type { DatasetPreview } from '@/types/dataset';
import type { AppErrorPayload } from '@/types/errors';

export const parseFileRequestSchema = z.object({
  type: z.literal('PARSE_FILE'),
  requestId: z.string().min(1),
  fileName: z.string().min(1),
  fileSizeBytes: z.number().int().positive(),
  buffer: z.instanceof(ArrayBuffer),
  sheetName: z.string().optional(),
  delimiter: z.enum([',', ';', '\t']).optional(),
  encoding: z.enum(['utf-8', 'windows-1256']).optional(),
  previewRowLimit: z.number().int().positive().max(10000).default(200),
});

export const cancelRequestSchema = z.object({
  type: z.literal('CANCEL'),
  requestId: z.string().min(1),
});

export const workerRequestSchema = z.discriminatedUnion('type', [
  parseFileRequestSchema,
  cancelRequestSchema,
]);

export type ParseFileRequest = z.infer<typeof parseFileRequestSchema>;
export type CancelRequest = z.infer<typeof cancelRequestSchema>;
export type WorkerRequest = z.infer<typeof workerRequestSchema>;

export type WorkerResponse =
  | {
      readonly type: 'READY';
    }
  | {
      readonly type: 'PROGRESS';
      readonly requestId: string;
      readonly stage: 'reading' | 'parsing' | 'profiling';
      readonly percent: number;
      readonly rowsProcessed?: number;
    }
  | {
      readonly type: 'PARSE_RESULT';
      readonly requestId: string;
      readonly preview: DatasetPreview;
    }
  | {
      readonly type: 'ERROR';
      readonly requestId: string | null;
      readonly error: AppErrorPayload;
    };
