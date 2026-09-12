import { error, type RequestEvent } from '@sveltejs/kit';
import { W1Client, W1ApiError } from '@w1/sdk';

export function getApiClient(event: RequestEvent): W1Client {
  return event.locals.w1;
}

export function handleApiError(err: unknown): never {
  if (err instanceof W1ApiError) {
    throw error(err.statusCode, {
      message: err.payload.message || 'API request failed',
      code: err.payload.code || 'API_ERROR',
      requestId: err.payload.requestId
    } as any);
  }

  const message = err instanceof Error ? err.message : 'Internal Server Error';
  throw error(500, {
    message,
    code: 'INTERNAL_SERVER_ERROR'
  } as any);
}
