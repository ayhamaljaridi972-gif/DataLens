/// <reference lib="webworker" />

import { AppError } from '@/types/errors';
import { executeParseFile } from './dataEngineCore';
import { workerRequestSchema, type WorkerResponse } from './protocol';

const ctx: DedicatedWorkerGlobalScope = self as DedicatedWorkerGlobalScope;
const cancelledRequests = new Set<string>();

function post(message: WorkerResponse): void {
  ctx.postMessage(message);
}

ctx.addEventListener('message', (event: MessageEvent<unknown>) => {
  const parsed = workerRequestSchema.safeParse(event.data);
  if (!parsed.success) {
    post({
      type: 'ERROR',
      requestId: null,
      error: {
        code: 'INVALID_MESSAGE',
        message: 'Invalid message payload received by data engine worker.',
        detail: parsed.error.message,
      },
    });
    return;
  }

  const message = parsed.data;
  if (message.type === 'CANCEL') {
    cancelledRequests.add(message.requestId);
    return;
  }

  try {
    executeParseFile(message, {
      emit: post,
      isCancelled: (id) => cancelledRequests.has(id),
      clearCancelled: (id) => {
        cancelledRequests.delete(id);
      },
    });
  } catch (err) {
    const appError =
      err instanceof AppError
        ? err
        : new AppError(
            'PARSE_FAILED',
            'Unexpected error while processing file.',
            err instanceof Error ? err.message : String(err),
          );
    post({
      type: 'ERROR',
      requestId: message.requestId,
      error: appError.toPayload(),
    });
  }
});

post({ type: 'READY' });
