import { defineEventHandler, isError, setResponseHeader, setResponseStatus, type H3Event } from 'h3';

/** Something that can't go on. The page shows the sentence, and with a `code` it knows what to ask for. */
export class Refusal extends Error {
  constructor(readonly status: number, message: string, readonly code = '') {
    super(message);
  }
}

/** Only our own sentences reach the browser. What went wrong inside stays in the log of the server. */
export function refuse(event: H3Event, err: unknown): { error: string; code?: string } {
  if (isError(err) && err.statusCode < 500) throw err;
  if (!(err instanceof Refusal)) console.error('[admin]', err);
  const { status, message, code } = err instanceof Refusal ? err : new Refusal(500, 'That didn’t work. Try again.');
  setResponseHeader(event, 'cache-control', 'no-store');
  setResponseStatus(event, status);
  return { error: message, code: code || undefined };
}
export const defineAdminHandler = <T>(answer: (event: H3Event) => Promise<T>) =>
  defineEventHandler(async (event) => {
    setResponseHeader(event, 'cache-control', 'no-store');
    try {
      return await answer(event);
    } catch (err) {
      return refuse(event, err);
    }
  });
