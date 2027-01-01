import type { H3Event } from 'h3';

/** Hands out keys or sets everything up, so pages can't ask for it. /api/session and /api/setup do that part. */
const NEVER = /^\/api\/v1\/(?:auth|setup)(?:\/|$)/i;
const ALLOWED = /^\/(?:api\/v1\/|health\/ready$)/i;
const SENT_ALONG = ['accept', 'accept-language', 'content-type', 'if-none-match', 'idempotency-key', 'x-requested-with'];

/** Asks the Arabic Diraco API something for whoever is signed in. For the pages, in the browser and while this server makes them. */
export async function askApi(event: H3Event, address: string, init: { method?: string; headers?: HeadersInit; body?: BodyInit | null; stream?: boolean } = {}): Promise<Response> {
  const [given = '', search] = address.split(/\?(.*)/s);
  const path = plainPath(given);
  if (!ALLOWED.test(path) || NEVER.test(path)) throw new Refusal(404, 'Not found.');
  await needInside(event);

  const sent = new Headers(init.headers);
  const headers = new Headers();
  for (const name of SENT_ALONG) if (sent.has(name)) headers.set(name, sent.get(name)!);
  return withKey(event, (key) => {
    headers.set('authorization', `Bearer ${key}`);
    return fetch(`${apiBase()}${path}${search ? `?${search}` : ''}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.body,
      redirect: 'manual',
      signal: init.stream ? undefined : AbortSignal.timeout(60_000),
      ...(init.stream ? { duplex: 'half' } : {})
    } as RequestInit).catch(() => { throw new Refusal(503, 'Arabic Diraco doesn’t answer right now. Try again in a moment.'); });
    // A file that is on its way can't be sent twice.
  }, !init.stream);
}
