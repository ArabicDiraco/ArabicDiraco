import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { RequestEvent } from '@sveltejs/kit';
import type { From } from './adminDoor';
import { siteUrl } from './authenticSession';
import { visitor, whole } from './limit';

/**
 * Admin is a server of its own, and nothing else has any business with the Admin part of this site. With ADMIN_LINK_SECRET on
 * both, Admin signs every question with everything in it, so a stolen key is worth nothing from another place, and nobody on the
 * way can change a question. Every signature works once. On a live site it has to be there: without it Admin stays closed.
 */

const LASTS = 60_000;
const used = new Map<string, number>();
const hash = (data: string | Uint8Array | null): string => createHash('sha256').update(data ?? '').digest('base64url');

export const linkSecret = (): string => process.env.ADMIN_LINK_SECRET?.trim() ?? '';
export const linkReady = (): boolean => linkSecret().length >= 32;

/** `off` only happens on a computer where somebody works on the site. */
export type Link = 'off' | 'good' | 'bad' | 'missing';

const seen = new WeakMap<App.Locals, From>();
/** Whose question Admin passes on. After readLink, which every request for Admin goes through first. */
export const readFrom = (event: RequestEvent): From => seen.get(event.locals) ?? { address: visitor(event).ip, agent: event.request.headers.get('user-agent') ?? '' };

/** Admin tells whose question it passes on, and that only counts with a good signature. */
export async function readLink(event: RequestEvent): Promise<{ link: Link; from: From }> {
  const h = event.request.headers;
  const own: From = { address: visitor(event).ip, agent: h.get('user-agent') ?? '' };
  if (!linkReady()) return { link: linkSecret() ? 'bad' : siteUrl().startsWith('https://') ? 'missing' : 'off', from: own };

  const [, time, once, given] = /^v1\.(\d{13})\.([\w-]{22})\.([\w-]{43})$/.exec(h.get('x-telebey-link') ?? '') ?? [];
  if (!time || Math.abs(Date.now() - Number(time)) > LASTS || used.has(once)) return { link: 'bad', from: own };
  let body = new Uint8Array();
  if (event.request.body) {
    body = new Uint8Array(await event.request.arrayBuffer());
    event.request = new Request(event.request, { body });
  }
  const address = h.get('x-telebey-address') ?? '';
  const from: From = { address: whole(address.trim().replace(/^::ffff:/i, '')), agent: own.agent };
  const right = createHmac('sha256', linkSecret())
    .update(['v1', time, once, event.request.method, event.url.pathname + event.url.search, hash(h.get('authorization')), hash(h.get('x-telebey-pass')), hash(body), address, from.agent].join('\n'))
    .digest();
  // The second look at `used` is for two of the same at once: reading a body takes a moment.
  if (!timingSafeEqual(right, Buffer.from(given, 'base64url')) || used.has(once)) return { link: 'bad', from: own };
  const now = Date.now();
  for (const [key, until] of used) if (until < now) used.delete(key);
  used.set(once, now + 2 * LASTS);
  seen.set(event.locals, from);
  return { link: 'good', from };
}
