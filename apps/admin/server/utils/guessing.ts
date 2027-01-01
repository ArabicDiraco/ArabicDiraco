import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIPv6 } from 'node:net';
import { getCookie, type H3Event } from 'h3';

/**
 * Slows down who guesses passwords, without letting them lock anybody out. A browser that signed in before carries a mark for that
 * account and has tries of its own. Everybody else shares a few tries for each account, so when somebody keeps guessing, only new
 * browsers have to wait. See “device cookies” by OWASP.
 */

const SPAN = 15 * 60_000;
const MOST = { account: 10, browser: 10, address: 30, all: 200 };
const tries = new Map<string, number[]>();

const own = randomBytes(32);
const seal = (text: string): string => createHmac('sha256', linkSecret() || own).update(`admin browser ${text}`).digest('base64url');
const clean = (account: string): string => account.trim().toLowerCase().slice(0, 200);

/** One household holds a whole block of IPv6 addresses, so that counts as one. */
function block(address: string): string {
  if (!isIPv6(address)) return address;
  const [head = '', tail] = address.toLowerCase().split('%')[0]!.split('::');
  const a = head ? head.split(':') : [];
  const b = tail ? tail.split(':') : [];
  return [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b].slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}

function count(key: string, max: number): boolean {
  const now = Date.now();
  if (tries.size > 20_000) for (const [k, times] of tries) if (times.at(-1)! < now - SPAN) tries.delete(k);
  const times = (tries.get(key) ?? []).filter((t) => t > now - SPAN);
  if (times.length >= max) return false;
  tries.set(key, [...times, now]);
  return true;
}
const forget = (keys: string[]): void => {
  for (const key of keys) {
    const left = (tries.get(key) ?? []).slice(0, -1);
    if (left.length) tries.set(key, left);
    else tries.delete(key);
  }
};

export const makeMark = (account: string): string => {
  const id = randomBytes(12).toString('base64url');
  return `${id}.${seal(`${id} ${clean(account)}`)}`;
};
function markOf(event: H3Event, account: string): string {
  const [id = '', given = ''] = (getCookie(event, cookieName(event, MARK)) ?? '').split('.');
  const right = seal(`${id} ${clean(account)}`);
  return given.length === right.length && timingSafeEqual(Buffer.from(given), Buffer.from(right)) ? id : '';
}

/**
 * Counts a try before the password is looked at, so many at once don't slip through. `right` takes it off again. `closed` is true
 * when this one has to wait, and `last` when it is the last one an unknown browser gets.
 */
export function startTry(event: H3Event, account: string): { closed: boolean; last: boolean; right: () => void } {
  const name = clean(account);
  const mark = markOf(event, account);
  const address = block(visitorAddress(event));
  const keys = mark ? [`browser ${mark}`] : [`account ${name}`, `address ${address}`, 'all'];
  const most = mark ? [MOST.browser] : [MOST.account, address ? MOST.address : Infinity, MOST.all];
  const counted: string[] = [];
  for (const [i, key] of keys.entries()) {
    if (!count(key, most[i]!)) {
      forget(counted);
      return { closed: true, last: false, right: () => {} };
    }
    counted.push(key);
  }
  return { closed: false, last: !mark && tries.get(`account ${name}`)!.length === MOST.account, right: () => forget(counted) };
}
