export interface W1ApiErrorPayload {
  code: string;
  message: string;
  requestId?: string;
  details?: Record<string, unknown>;
}

export class W1ApiError extends Error {
  public readonly code: string;
  public readonly requestId?: string;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;
  public readonly payload: W1ApiErrorPayload;

  constructor(statusCode: number, payload: W1ApiErrorPayload) {
    super(payload.message || `W1 API Error (${payload.code || statusCode})`);
    this.name = "W1ApiError";
    this.statusCode = statusCode;
    this.code = payload.code || "UNKNOWN_ERROR";
    this.requestId = payload.requestId;
    this.details = payload.details;
    this.payload = payload;
  }
}
