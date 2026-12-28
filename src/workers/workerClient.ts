import type { DatasetPreview } from '@/types/dataset';
import { AppError } from '@/types/errors';
import type { WorkerRequest, WorkerResponse } from './protocol';

export interface ParseProgressEvent {
  readonly stage: 'reading' | 'parsing' | 'profiling';
  readonly percent: number;
  readonly rowsProcessed?: number;
}

export interface ParseFileOptions {
  readonly requestId?: string;
  readonly sheetName?: string;
  readonly delimiter?: ',' | ';' | '\t';
  readonly encoding?: 'utf-8' | 'windows-1256';
  readonly previewRowLimit?: number;
  readonly onProgress?: (progress: ParseProgressEvent) => void;
}

interface PendingTask {
  readonly resolve: (preview: DatasetPreview) => void;
  readonly reject: (error: AppError) => void;
  readonly onProgress?: (progress: ParseProgressEvent) => void;
}

/**
 * Typed main-thread client for the off-thread DataEngine Web Worker.
 * Uses Transferable ArrayBuffers to avoid copying large file payloads in memory.
 */
export class DataEngineClient {
  private worker: Worker | null = null;
  private readonly pending = new Map<string, PendingTask>();
  private requestCounter = 0;

  private ensureWorker(): Worker {
    if (this.worker) {
      return this.worker;
    }

    const worker = new Worker(new URL('./dataEngine.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.type === 'READY') {
        return;
      }

      if (msg.type === 'PROGRESS') {
        const task = this.pending.get(msg.requestId);
        if (task?.onProgress) {
          const payload: ParseProgressEvent = {
            stage: msg.stage,
            percent: msg.percent,
            ...(msg.rowsProcessed !== undefined ? { rowsProcessed: msg.rowsProcessed } : {}),
          };
          task.onProgress(payload);
        }
        return;
      }

      if (msg.type === 'PARSE_RESULT') {
        const task = this.pending.get(msg.requestId);
        if (task) {
          this.pending.delete(msg.requestId);
          task.resolve(msg.preview);
        }
        return;
      }

      if (msg.type === 'ERROR') {
        const error = new AppError(msg.error.code, msg.error.message, msg.error.detail);
        if (msg.requestId) {
          const task = this.pending.get(msg.requestId);
          if (task) {
            this.pending.delete(msg.requestId);
            task.reject(error);
          }
        } else {
          this.rejectAll(error);
        }
      }
    });

    worker.addEventListener('error', (event) => {
      this.rejectAll(
        new AppError('WORKER_CRASHED', 'Data engine worker crashed.', event.message),
      );
      this.dispose();
    });

    this.worker = worker;
    return worker;
  }

  private rejectAll(error: AppError): void {
    for (const [, task] of this.pending) {
      task.reject(error);
    }
    this.pending.clear();
  }

  public async parseFile(file: File, options: ParseFileOptions = {}): Promise<DatasetPreview> {
    const worker = this.ensureWorker();
    this.requestCounter += 1;
    const requestId = options.requestId ?? `req_${Date.now()}_${this.requestCounter}`;

    options.onProgress?.({ stage: 'reading', percent: 5 });
    const buffer = await file.arrayBuffer();

    return new Promise<DatasetPreview>((resolve, reject) => {
      this.pending.set(requestId, {
        resolve,
        reject,
        ...(options.onProgress ? { onProgress: options.onProgress } : {}),
      });

      const message: WorkerRequest = {
        type: 'PARSE_FILE',
        requestId,
        fileName: file.name,
        fileSizeBytes: file.size,
        buffer,
        ...(options.sheetName !== undefined ? { sheetName: options.sheetName } : {}),
        ...(options.delimiter !== undefined ? { delimiter: options.delimiter } : {}),
        ...(options.encoding !== undefined ? { encoding: options.encoding } : {}),
        previewRowLimit: options.previewRowLimit ?? 200,
      };

      worker.postMessage(message, [buffer]);
    });
  }

  public cancel(requestId?: string): void {
    if (!this.worker) {
      return;
    }
    if (requestId) {
      const msg: WorkerRequest = { type: 'CANCEL', requestId };
      this.worker.postMessage(msg);
      const task = this.pending.get(requestId);
      if (task) {
        this.pending.delete(requestId);
        task.reject(new AppError('TASK_CANCELLED', 'Processing was cancelled.'));
      }
      return;
    }

    for (const id of Array.from(this.pending.keys())) {
      this.cancel(id);
    }
  }

  public dispose(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.rejectAll(new AppError('TASK_CANCELLED', 'Data engine was disposed.'));
  }
}
