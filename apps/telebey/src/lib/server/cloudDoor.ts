import { json, type RequestEvent } from '@sveltejs/kit';
import type { Person, Visitor } from './cloudAccess';
import { authenticateCloudApiKey } from './cloudStore';
import type { Sender } from './cloudDropbox';
import { secureCookies } from './authenticSession';
import { visitor } from './limit';
import { sorry } from './sorry';

/** What the addresses of Cloud have in common: who is asking, and how we say no. */

export const SIGN_IN = 'Sign in first.';

/** A program with a key, or somebody signed in. A key counts first, so a program never acts as the person whose browser it runs in. */
export async function cloudUser(event: RequestEvent): Promise<{ user: Person; sdk: boolean } | null> {
  const key = (event.request.headers.get('x-cloud-key') ?? event.request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (key.startsWith('tbc_')) {
    const user = await authenticateCloudApiKey(key, event.route.id ?? '', visitor(event).ip);
    return user && { user, sdk: true };
  }
  return event.locals.user ? { user: event.locals.user, sdk: false } : null;
}

/** For the addresses that are only for programs. */
export async function cloudKey(event: RequestEvent): Promise<Person | null> {
  const who = await cloudUser(event);
  return who?.sdk ? who.user : null;
}
export const NO_KEY = 'This key doesn’t work.';

export const linkCookie = (token: string): string => `tb_cloud_unlock_${token}`;
export const requestCookie = (hash: string): string => `tb_cloud_req_${hash}`;
const isToken = (value: string | null | undefined): value is string => /^[\w-]{6,64}$/.test(value ?? '');

/** Somebody signed in, somebody with a link, or both. */
export function cloudVisitor(event: RequestEvent, link: string | null | undefined, user: Person | null = event.locals.user): Visitor {
  return isToken(link) ? { user, link, unlock: event.cookies.get(linkCookie(link)) } : { user };
}

/** Who sends a file in pieces. A code from a phone or a page for files counts before being signed in. */
export async function cloudSender(event: RequestEvent, body: Record<string, unknown> = {}): Promise<Sender> {
  const said = (header: string, field: string) => (event.request.headers.get(header) ?? String(body[field] ?? '')).trim();
  const phone = said('x-wireless-token', 'wirelessToken');
  if (phone) return { phone };
  const request = said('x-request-hash', 'requestHash');
  if (request) return { request, unlock: isToken(request) ? event.cookies.get(requestCookie(request)) : undefined };
  return (await cloudUser(event)) ?? {};
}

/** For 12 hours. The ticket stops working at once when the password changes. */
export function keepUnlocked(event: RequestEvent, name: string, ticket: string): void {
  event.cookies.set(name, ticket, { path: '/', httpOnly: true, sameSite: 'lax', secure: secureCookies(), maxAge: 60 * 60 * 12 });
}

export const no = (error: string, status = 400): Response => json({ error }, { status, headers: { 'cache-control': 'no-store' } });

export const problem = (err: unknown, status = 400): Response => sorry(err, undefined, status, { 'cache-control': 'no-store' });

export const bodyOf = async (event: RequestEvent): Promise<Record<string, unknown>> => {
  const body: unknown = await event.request.json().catch(() => null);
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
};
/** Text, or nothing when it was left out. */
export const text = (value: unknown): string | undefined => (value === undefined || value === null ? undefined : String(value));

export async function filesOf(event: RequestEvent): Promise<{ form: FormData; files: File[] } | null> {
  const form = await event.request.formData().catch(() => null);
  if (!form) return null;
  const files = [...form.getAll('files'), ...form.getAll('file')].filter((x): x is File => x instanceof File && x.size > 0);
  return { form, files };
}
