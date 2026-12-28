export type AppErrorCode =
  | 'FILE_EMPTY'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_FORMAT'
  | 'PARSE_FAILED'
  | 'WORKER_CRASHED'
  | 'WORKER_TIMEOUT'
  | 'TASK_CANCELLED'
  | 'INVALID_MESSAGE';

export interface AppErrorPayload {
  readonly code: AppErrorCode;
  readonly message: string;
  readonly detail?: string;
}

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly detail?: string;

  constructor(code: AppErrorCode, message: string, detail?: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    if (detail !== undefined) {
      this.detail = detail;
    }
  }

  public toPayload(): AppErrorPayload {
    return this.detail !== undefined
      ? { code: this.code, message: this.message, detail: this.detail }
      : { code: this.code, message: this.message };
  }
}
