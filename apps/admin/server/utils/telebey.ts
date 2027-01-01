import { createHash, createHmac, randomBytes } from 'node:crypto';
import { getHeader, type H3Event } from 'h3';

const hash = (data: string | Uint8Array): string => createHash('sha256').update(data).digest('base64url');

/** Signs a question, so the other server knows it comes from here and that nobody changed it on the way. Good for one time, for a minute. */
function sign(secret: string, what: string[]): string {
  const start = ['v1', String(Date.now()), randomBytes(16).toString('base64url')];
  return [...start, createHmac('sha256', secret).update([...start, ...what].join('\n')).digest('base64url')].join('.');
}

export interface Question {
  method?: string;
  token?: string;
  pass?: string;
  body?: Uint8Array;
  type?: string;
  wait?: number;
}

/**
 * Asks the Telebey site something for whoever is in front of Admin. With ADMIN_LINK_SECRET the question is signed with everything in
 * it, so that site knows that it comes from here and that nobody changed it on the way. See adminLink.ts there.
 */
export async function askTelebey(event: H3Event, path: string, q: Question = {}): Promise<Response> {
  const url = new URL(telebeyBase() + path);
  const method = q.method ?? 'GET';
  const agent = getHeader(event, 'user-agent') ?? '';
  const address = visitorAddress(event);
  const authorization = q.token ? `Bearer ${q.token}` : '';
  const headers: Record<string, string> = { accept: 'application/json', 'user-agent': agent };
  if (authorization) headers.authorization = authorization;
  if (q.pass) headers['x-telebey-pass'] = q.pass;
  if (q.body) headers['content-type'] = q.type || 'application/json';
  if (linkSecret()) {
    headers['x-telebey-link'] = sign(linkSecret(), [method, url.pathname + url.search, hash(authorization), hash(q.pass ?? ''), hash(q.body ?? ''), address, agent]);
    headers['x-telebey-address'] = address;
  }
  try {
    return await fetch(url, { method, headers, body: q.body as BodyInit | undefined, redirect: 'manual', signal: AbortSignal.timeout(q.wait ?? 30_000) });
  } catch {
    throw new Refusal(503, 'The Telebey site doesn’t answer right now. Try again in a moment.');
  }
}

/** Asks the chatbot for social media something, with the name of the administrator who wants it. See security.mjs there. */
export async function askChatbot(who: string, method: string, path: string, body?: Uint8Array): Promise<Response> {
  if (chatbotSecret().length < 32) throw new Refusal(503, 'The chatbot isn’t connected to Admin yet. Put the same secret in TELEBEY_SOCIAL_ADMIN_TOKEN here and in ADMIN_API_TOKEN there, at least 32 characters.');
  const url = new URL(`${chatbotBase()}/api/admin${path}`);
  const name = encodeURIComponent(who.slice(0, 80));
  try {
    return await fetch(url, {
      method,
      headers: {
        accept: 'application/json', 'x-telebey-who': name, ...(body ? { 'content-type': 'application/json' } : {}),
        'x-telebey-link': sign(chatbotSecret(), [method, url.pathname + url.search, name, hash(body ?? '')])
      },
      body: body as BodyInit | undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000)
    });
  } catch {
    throw new Refusal(503, 'The chatbot doesn’t answer right now. Try again in a moment.');
  }
}

export const jsonBody = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));
