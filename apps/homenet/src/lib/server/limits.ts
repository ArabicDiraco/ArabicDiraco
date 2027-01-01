/**
 * Slows down someone who sends the open forms over and over. The counts are kept in memory, so they start again with
 * the site.
 */
export type From = { request: Request; getClientAddress: () => string };

const LOCAL = /^(::1$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|f[cd]|fe80:)/i;
const sent = new Map<string, number[]>();

/**
 * The visitor's address. When the site is behind a proxy on its own network, that proxy adds the address as the last
 * one; what is before it can be made up by the visitor. Empty when it is not known.
 */
function addressOf({ request, getClientAddress }: From): string {
  let address = '';
  try {
    address = getClientAddress();
  } catch {
    // ADDRESS_HEADER is set, but this request came without it.
  }
  address = address.replace(/^::ffff:/i, '');
  if (!address || LOCAL.test(address)) {
    address = (request.headers.get('x-forwarded-for')?.split(',').at(-1) ?? '').trim().replace(/^::ffff:/i, '');
  }
  if (!address || LOCAL.test(address)) return '';
  // One connection has a whole block of IPv6 addresses.
  return address.includes(':') ? address.split(':').slice(0, 4).join(':') : address;
}

/** True when this visitor already sent `max` of this kind in the last `minutes`. Otherwise it counts this one. */
export function tooMany(from: From, kind: string, max: number, minutes: number): boolean {
  const address = addressOf(from);
  // Without an address everyone would share one count, and one person could close the form for all.
  if (!address) return false;
  const now = Date.now();
  if (sent.size > 5_000) for (const [key, times] of sent) if (times[times.length - 1] < now - 86_400_000) sent.delete(key);
  const key = `${kind} ${address}`;
  const recent = (sent.get(key) ?? []).filter((time) => time > now - minutes * 60_000);
  const full = recent.length >= max;
  if (!full) recent.push(now);
  sent.set(key, recent);
  return full;
}

export const TOO_MANY = 'You sent this many times. Please wait a few minutes and try again.';
