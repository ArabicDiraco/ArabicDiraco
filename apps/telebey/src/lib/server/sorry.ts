import { json } from '@sveltejs/kit';
import { tooManyBy } from './limit';
import { note } from './securityLog';

/**
 * What we throw ourselves is a sentence for whoever asked. Everything else, such as an error of the database, says something about
 * the inside of the server. That stays in our own log.
 */
export const isForVisitors = (err: unknown): err is Error => err instanceof Error && err.constructor === Error && !('code' in err);

/** For our own log only, also when we throw it ourselves. */
export class Inside extends Error {}

export const WENT_WRONG = 'Something went wrong on our side. Try again.';

const MANY = 30;
const SPAN = 10 * 60_000;
let lately: number[] = [];
/** For our own log. When it happens a lot, somebody has to look. */
export function wentWrong(err: unknown): void {
  console.error('[site]', err);
  const now = Date.now();
  lately = [...lately.filter((t) => t > now - SPAN), now].slice(-MANY);
  if (lately.length === MANY && !tooManyBy('the site', 'errors', 1)) void note('site.errors', { details: { 'in ten minutes': `${MANY} or more`, last: err instanceof Error ? err.message : String(err) } });
}

/** `otherwise` is what the visitor reads when the error isn't meant for them. */
export function sorry(err: unknown, otherwise = WENT_WRONG, status = 400, headers: Record<string, string> = {}): Response {
  if (isForVisitors(err)) return json({ error: err.message }, { status, headers });
  wentWrong(err);
  return json({ error: otherwise }, { status: 500, headers });
}
