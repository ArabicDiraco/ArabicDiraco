import { isIPv6 } from 'node:net';
import type { RequestEvent } from '@sveltejs/kit';

const HOUR = 3_600_000;
const seen = new Map<string, number[]>();
const LOCAL = /^(?:::1(?:::\/64)?$|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|f[cd][0-9a-f]{2}:|fe80:)/i;

type Asker = Pick<RequestEvent, 'request' | 'getClientAddress'>;
const direct = ({ getClientAddress }: Asker) => { try { return getClientAddress(); } catch { return ''; } };

/** One household or phone holds a whole block of IPv6 addresses, so those count as one. */
export function whole(ip: string): string {
  if (!isIPv6(ip)) return ip.toLowerCase();
  const [head, tail = ''] = ip.toLowerCase().split('%')[0].split('::');
  const a = head ? head.split(':') : [];
  const b = ip.includes('::') ? (tail ? tail.split(':') : []) : [];
  const all = ip.includes('::') ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b] : a;
  if (all.slice(0, 7).every((x) => /^0*$/.test(x)) && /^0*1$/.test(all[7] ?? '')) return '::1';
  return `${all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/**
 * Who is asking. `local` is an address inside our own network: then the proxy doesn't pass the visitor's address on, and
 * everybody shares one. `sure` means that visitors can't make the address up themselves.
 */
export function visitor(event: Asker): { ip: string; local: boolean; sure: boolean } {
  const h = event.request.headers;
  const own = direct(event).trim().replace(/^::ffff:/i, '');
  // ADDRESS_HEADER tells the server which header to trust. Without it, use what proxies usually send.
  const told = process.env.ADDRESS_HEADER ? '' : h.get('cf-connecting-ip') || h.get('x-forwarded-for')?.split(',')[0] || h.get('x-real-ip') || '';
  const ip = whole((told || own).trim().replace(/^::ffff:/i, ''));
  return { ip, local: !ip || LOCAL.test(ip), sure: !told };
}

function count(key: string, max: number, span: number): boolean {
  const now = Date.now();
  if (seen.size > 20_000) for (const [k, times] of seen) if (times[times.length - 1] < now - 24 * HOUR) seen.delete(k);
  const times = (seen.get(key) ?? []).filter((t) => t > now - span);
  if (times.length >= max) return true;
  seen.set(key, [...times, now]);
  return false;
}

/**
 * Counts what one internet address sends in an hour, against spam. An address inside our own network means that the
 * proxy doesn't pass the visitor's on. Then nobody is limited, because everyone would share one count.
 */
export function tooMany(event: Asker, what: string, max: number): boolean {
  const { ip, local } = visitor(event);
  return !local && count(`${what} ${ip}`, max, HOUR);
}

/** Whether they reached it already, without counting this one. */
export function hadTooMany(event: Asker, what: string, max: number): boolean {
  const { ip, local } = visitor(event);
  return !local && (seen.get(`${what} ${ip}`) ?? []).filter((t) => t > Date.now() - HOUR).length >= max;
}

/** The same for one member or one link, wherever they are. */
export const tooManyBy = (who: string, what: string, max: number, hours = 1): boolean => count(`${what} by ${who}`, max, hours * HOUR);

export const TOO_MANY = 'That’s a lot in one hour. Try again later.';
