/** The supplier answered, and not with a yes. From status 500 on, it may work later. */
export class Refused extends Error {
  constructor(readonly status: number, detail = '', readonly code = '') {
    super(`${detail || 'Refused'} (${code ? `${code}, ` : ''}HTTP ${status})`);
  }
}

/** Nobody knows whether it was bought. It is looked up first, and never bought again before that is clear. */
export class Unclear extends Error {}

/** It was bought, and the supplier is still busy with it. */
export class NotReady extends Error {}

/** It went wrong before the question itself was asked, such as when signing in. So nothing was bought. */
export class NotAsked extends Error {
  constructor(readonly why: unknown) {
    super(why instanceof Error ? why.message : String(why));
  }
}

const NEVER_LEFT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);
/** The supplier can't have done anything, because it never got the question. */
export function neverAsked(err: unknown): boolean {
  if (err instanceof NotAsked) return true;
  // fetch throws a TypeError when it can't connect, with the reason in its cause.
  const cause = err instanceof TypeError ? (err.cause as { code?: string; errors?: { code?: string }[] } | undefined) : undefined;
  return NEVER_LEFT.has(cause?.code ?? cause?.errors?.[0]?.code ?? '');
}

const isLate = (err: unknown): boolean => err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
/** No answer, or one that says nothing about what happened. */
export const noAnswer = (err: unknown): boolean => isLate(err) || err instanceof TypeError || err instanceof SyntaxError || (err instanceof Refused && err.status >= 500);

/** In words for Admin. */
export function reason(err: unknown): string {
  const why = err instanceof NotAsked ? err.why : err;
  if (isLate(why)) return 'No answer in time.';
  if (why instanceof TypeError) return 'It can’t be reached.';
  return why instanceof Error ? why.message : String(why);
}
/** Whether it looks like the supplier itself is down. */
export const isSilent = (err: unknown): boolean => noAnswer(err instanceof NotAsked ? err.why : err);

/** For a supplier where nothing can be looked up afterwards: without a clear answer it may have been bought. */
export async function orUnclear<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    throw !neverAsked(err) && noAnswer(err) ? new Unclear(reason(err)) : err;
  }
}
