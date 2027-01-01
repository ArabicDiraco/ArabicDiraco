import { json, type RequestEvent } from '@sveltejs/kit';
import { needsAdmin } from './adminAccess';
import { siteUrl } from './authenticSession';
import { stopPage } from './closedPage';
import { tooManyBy, visitor } from './limit';
import { note } from './securityLog';
import { isShutOut, listShutOut, nowSure, shutByItself, startShutOut, sureOfAddresses } from './shutOut';
import { getDb } from './telebeyStore';

/**
 * The front door. What the site doesn't need is refused here, before a page, a file or the database is touched:
 * unknown methods, crooked addresses, burglars' tools, writes sent by other websites, bodies that are too big, and floods.
 * An address that keeps trying burglars' tools is shut out for a while, see shutOut.ts. Admin > Firewall shows what was refused.
 */

const MINUTE = 60_000;
const KB = 1024;
const MB = 1024 * KB;

const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']);
const LONGEST_ADDRESS = 2048;
/** A ZIP names everything that goes in it. */
const LONGEST_ZIP = 8192;
/** Hidden slashes, line breaks and zero bytes. No address of ours has them. */
const CROOKED = /%(?:00|0a|0d|2f|5c|25)|[\\\x00-\x1f\x7f]|\/\//i;
/** What robots look for on every website, and what we don't have. */
const TOOLS = new RegExp(
  [
    String.raw`\/\.(?!well-known(?:\/|$))`,
    String.raw`\.(?:php\d?|phtml|phar|aspx?|ashx|asmx|jspx?|cgi|pl|env|bak|old|orig|save|sql|sqlite3?|db|ini|conf|cfg|config|log|swp|htaccess|htpasswd|ya?ml|pem|key|tar|t?gz|rar|7z|zip|exe|dll|sh|bat)(?:\/|$)`,
    String.raw`^\/(?:(?:en|ar)\/)?(?:wp|wordpress|wp-[\w-]+|xmlrpc|phpmyadmin|pma|mysql|adminer|cgi-bin|vendor|node_modules|actuator|solr|jenkins|hnap1|boaform|owa|ecp|autodiscover|administrator|typo3|drupal|joomla|magento|manager|console|server-status|telescope|_ignition|debug|etc|proc|bin|var)(?:\/|$)`
  ].join('|'),
  'i'
);
/** Called by the servers of Stripe, the supplier, and Slack. All sign what they send. */
const SIGNED = new Set([
  '/api/payments/stripe',
  '/api/supplier/webhook',
  '/api/slack/commands',
  '/api/slack/interactions',
  '/api/slack/events',
  '/api/v1/providers/webhooks/[provider]'
]);
/** Whole files at once. BODY_SIZE_LIMIT decides how big. Everything else sends files in pieces. */
const WHOLE_FILES = new Set([
  '/api/telebey/media', '/api/telebey/cloud/upload', '/api/telebey/cloud/v1/upload',
  '/api/telebey/cloud/wireless/[token]', '/api/telebey/cloud/requests/[hash]'
]);
const PIECE = '/api/telebey/cloud/uploads/[id]';
/** These take the small picture of a photo. */
const THUMBS = new Set(['/api/telebey/cloud/thumb/[hash]', `${PIECE}/complete`]);
/** Sending a folder of small photos asks for a lot at once. */
const SENDING = new Set([PIECE, '/api/telebey/cloud/uploads/init', ...THUMBS]);
const ZIP = '/api/telebey/cloud/zip';
/** These take files, pictures or something with a seal on it. The rest of the API takes JSON, see shapes.ts. */
export const takesBytes = (id: string): boolean => WHOLE_FILES.has(id) || THUMBS.has(id) || SIGNED.has(id) || id === PIECE;
/** Room for one piece of a file. The site, the app and the SDK send 1 MB at a time. */
export const PIECE_BYTES = 4 * MB;

export type Reason = 'method' | 'address' | 'tools' | 'other-site' | 'size' | 'body' | 'speed' | 'shut-out';
const TEXT: Record<Reason, [number, string]> = {
  method: [405, 'This address doesn’t take that.'],
  address: [400, 'This address isn’t right.'],
  tools: [404, 'Not found.'],
  'other-site': [403, 'This came from another website, so we stopped it.'],
  size: [413, 'That is too big.'],
  body: [400, 'Something you filled in isn’t right. Check it and try again.'],
  speed: [429, 'That’s a lot at once. Wait a minute and try again.'],
  'shut-out': [403, 'Strange requests came from your internet address, so we closed it for a while. You can still sign in.']
};
/** Members come in from a shut out address too, because many phones share one. So signing in stays open. */
const TO_SIGN_IN = /^\/(?:login|authentic)(?:\/|$)/;

const since = new Date().toISOString();
const refused: Record<Reason, number> = { method: 0, address: 0, tools: 0, 'other-site': 0, size: 0, body: 0, speed: 0, 'shut-out': 0 };
const latest: { at: string; reason: Reason; method: string; path: string; address: string }[] = [];
const strikes = new Map<string, number[]>();
const speed = new Map<string, { n: number; until: number }>();

const STRIKES = 12;
const STRIKE_SPAN = 10 * MINUTE;
/** So many refusals for speed in ten minutes is more than an impatient person can do. */
const FLOOD = 600;

/** True once there are `most` of them in ten minutes. Then it starts again. */
function reached(key: string, most: number): boolean {
  const now = Date.now();
  if (strikes.size > 5000) for (const [k, times] of strikes) if (times[times.length - 1] < now - STRIKE_SPAN) strikes.delete(k);
  const times = [...(strikes.get(key) ?? []).filter((t) => t > now - STRIKE_SPAN), now];
  strikes.set(key, times);
  if (times.length < most) return false;
  strikes.delete(key);
  return true;
}

/** At most `max` a minute for one address. */
function tooFast(kind: string, ip: string, max: number): boolean {
  const now = Date.now();
  if (speed.size > 20_000) for (const [k, v] of speed) if (v.until < now) speed.delete(k);
  const key = `${kind} ${ip}`;
  const found = speed.get(key);
  if (!found || found.until < now) {
    speed.set(key, { n: 1, until: now + MINUTE });
    return false;
  }
  return ++found.n > max;
}

function ours(origin: string, event: RequestEvent): boolean {
  if (origin === event.url.origin || origin === new URL(siteUrl()).origin) return true;
  // A browser fills in Host itself, so when both agree the page came from here.
  try { return new URL(origin).host === event.request.headers.get('host'); } catch { return false; }
}

/** Another website that makes a visitor's browser do something here. Programs send none of these headers and have no cookies of a visitor. */
function fromOtherSite(event: RequestEvent, reads: boolean): boolean {
  const h = event.request.headers;
  const site = h.get('sec-fetch-site');
  const elsewhere = !!site && site !== 'same-origin' && site !== 'none';
  if (reads) return elsewhere && event.url.pathname.startsWith('/api/') && h.get('sec-fetch-mode') !== 'navigate';
  const origin = h.get('origin');
  return origin ? !ours(origin, event) : elsewhere;
}

function mostBytes(event: RequestEvent): number {
  const id = event.route.id ?? '';
  if (WHOLE_FILES.has(id)) return Infinity;
  if (id === PIECE) return PIECE_BYTES;
  if (THUMBS.has(id)) return 100 * KB;
  if (SIGNED.has(id)) return MB;
  return needsAdmin(id, event.request.method, event.url.searchParams) ? 2 * MB : 64 * KB;
}

type Reader = ReadableStreamDefaultReader<Uint8Array>;
/** Reads on for a while and keeps nothing. Hanging up on somebody who is still sending would lose our answer. */
async function letRunOut(from: Reader): Promise<void> {
  const until = Date.now() + 10_000;
  for (let n = 0; n < 16 * MB && Date.now() < until; ) {
    const { done, value } = await from.read();
    if (done) return;
    n += value.byteLength;
  }
  await from.cancel();
}

/** For a body that doesn't say how big it is: stops once it is too big. */
function capped(request: Request, max: number): Request {
  const from: Reader = request.body!.getReader();
  let n = 0;
  const body = new ReadableStream<Uint8Array>({
    async pull(to) {
      const { done, value } = await from.read();
      if (done) return to.close();
      n += value.byteLength;
      if (n <= max) return to.enqueue(value);
      to.error(new Error(TEXT.size[1]));
      void letRunOut(from).catch(() => undefined);
    },
    cancel: (why) => from.cancel(why)
  });
  return new Request(request, { body, duplex: 'half' } as RequestInit);
}

/** Counts it for Admin and makes the answer. */
export function countRefused(event: RequestEvent, reason: Reason): Response {
  const { method } = event.request;
  const { pathname } = event.url;
  const address = visitor(event).ip;
  refused[reason]++;
  thisMinute.reasons[reason] = (thisMinute.reasons[reason] ?? 0) + 1;
  if (thisMinute.addresses.size < 5000 || thisMinute.addresses.has(address)) thisMinute.addresses.set(address, (thisMinute.addresses.get(address) ?? 0) + 1);
  latest.unshift({ at: new Date().toISOString(), reason, method: method.slice(0, 10), path: pathname.slice(0, 120), address });
  latest.length = Math.min(latest.length, 60);
  const [status, text] = TEXT[reason];
  const headers: Record<string, string> = { 'cache-control': 'no-store' };
  if (status === 429) headers['retry-after'] = '60';
  if (status === 405) headers.allow = [...METHODS].join(', ');
  if (pathname.startsWith('/api/') || (method !== 'GET' && method !== 'HEAD')) return json({ error: text }, { status, headers });
  const page = reason === 'speed' || reason === 'shut-out';
  return new Response(page ? stopPage(text, reason === 'shut-out') : text, { status, headers: { ...headers, 'content-type': `text/${page ? 'html' : 'plain'}; charset=utf-8` } });
}

/** Returns the refusal, or null when the request may go on. */
export function guard(event: RequestEvent): Response | null {
  const { request, url } = event;
  const { ip, local, sure } = visitor(event);
  if (!local) nowSure(sure);
  const reads = request.method === 'GET' || request.method === 'HEAD';
  const elsewhere = fromOtherSite(event, reads);

  const refuse = (reason: Reason): Response => {
    // Another website could make a visitor's own browser ask for these, so then it doesn't count against them.
    if ((reason === 'tools' || reason === 'address') && !local && sure && !elsewhere && request.headers.get('sec-fetch-site') !== 'cross-site' && reached(ip, STRIKES)) {
      void shutByItself(ip, 'Kept trying burglars’ tools').catch((err) => console.error('[firewall]', err));
    }
    return countRefused(event, reason);
  };

  // Nobody can make up a session, so a member is counted as that member. Many phones share one address.
  const member = local ? null : event.locals.user;
  if (!local && !member && isShutOut(ip) && !TO_SIGN_IN.test(event.route.id ?? '') && !SIGNED.has(event.route.id ?? '')) return refuse('shut-out');
  if (!METHODS.has(request.method)) return refuse('method');
  if (url.pathname.length + url.search.length > (event.route.id === ZIP ? LONGEST_ZIP : LONGEST_ADDRESS) || CROOKED.test(url.pathname) || /%00/.test(url.search)) return refuse('address');
  if (TOOLS.test(url.pathname) && !event.route.id?.startsWith('/media/')) return refuse('tools');
  if (elsewhere) return refuse('other-site');
  if (!local) {
    const who = member ? `member ${member.id}` : ip;
    if (tooFast('any', who, 1200) || (!reads && (SENDING.has(event.route.id ?? '') ? tooFast('piece', who, 900) : tooFast('write', who, 180)))) {
      if (reached(`speed ${who}`, FLOOD) && !tooManyBy(who, 'flood', 1)) void note(member ? 'member.flood' : 'firewall.flood', { who: member?.id, address: ip });
      return refuse('speed');
    }
  }
  if (!reads && request.body) {
    const max = mostBytes(event);
    const said = request.headers.get('content-length');
    if (said && Number(said) > max) {
      void letRunOut(request.body.getReader()).catch(() => undefined);
      return refuse('size');
    }
    if (!said && Number.isFinite(max)) event.request = capped(request, max);
  }
  return null;
}

// ─── Counting ───────────────────────────────────────────────────────────────

let thisMinute: { reasons: Partial<Record<Reason, number>>; addresses: Map<string, number> } = { reasons: {}, addresses: new Map() };
/** How many were refused in each of the last minutes. */
const minutes: number[] = [];
const FIVE = 5;
const DAY_OF_MINUTES = 24 * 60;

let ready: Promise<unknown> | null = null;
async function table() {
  const db = await getDb();
  await (ready ??= db.execute('CREATE TABLE IF NOT EXISTS telebey_refused (hour TEXT NOT NULL, reason TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (hour, reason))').catch((err) => {
    ready = null;
    throw err;
  }));
  return db;
}

/** Every minute: keeps the count, tells the log system outside, and sees when somebody attacks the site with all they have. */
export async function countMinute(): Promise<void> {
  const { reasons, addresses } = thisMinute;
  thisMinute = { reasons: {}, addresses: new Map() };
  const n = Object.values(reasons).reduce((sum, x) => sum + x, 0);
  minutes.push(n);
  if (minutes.length > DAY_OF_MINUTES) minutes.shift();
  if (!n) return;
  const most = [...addresses].sort((a, b) => b[1] - a[1]).slice(0, 5);
  console.info(JSON.stringify({ log: 'telebey-firewall', at: new Date().toISOString(), refused: n, reasons, addresses: addresses.size, most: Object.fromEntries(most) }));

  const now = minutes.slice(-FIVE).reduce((sum, x) => sum + x, 0);
  const before = minutes.slice(0, -FIVE);
  const normal = before.length ? (before.reduce((sum, x) => sum + x, 0) / before.length) * FIVE : 0;
  if (now > Math.max(1500, 10 * normal) && !tooManyBy('the site', 'attack', 1)) {
    void note('firewall.attack', { details: { 'refused in five minutes': now, 'addresses in the last minute': addresses.size, most: most.map(([a, x]) => `${a} (${x})`).join(', ') } });
  }

  const hour = new Date().toISOString().slice(0, 13);
  const db = await table();
  await db.batch(
    Object.entries(reasons).map(([reason, x]) => ({ sql: 'INSERT INTO telebey_refused (hour, reason, n) VALUES (?, ?, ?) ON CONFLICT(hour, reason) DO UPDATE SET n = n + excluded.n', args: [hour, reason, x] })),
    'write'
  );
}

/** Refused in every hour since then. Hours without any are left out. */
export async function refusedSince(at: string): Promise<{ hour: string; n: number }[]> {
  const { rows } = await (await table()).execute({ sql: 'SELECT hour, SUM(n) AS n FROM telebey_refused WHERE hour >= ? GROUP BY hour ORDER BY hour', args: [at.slice(0, 13)] });
  return rows.map((r) => ({ hour: `${r.hour}:00:00.000Z`, n: Number(r.n) }));
}
export const dropRefusedBefore = async (at: string): Promise<unknown> => (await table()).execute({ sql: 'DELETE FROM telebey_refused WHERE hour < ?', args: [at.slice(0, 13)] });

export const startFirewall = startShutOut;

/** For Admin. */
export const firewallState = () => ({
  since,
  refused,
  latest,
  /** null: no visitor from outside yet. false: visitors could make their address up, so nobody is shut out by itself. */
  sureOfAddresses: sureOfAddresses(),
  shutOut: listShutOut()
});
/** What an address tried lately, to keep with an incident. */
export const triedFrom = (address: string) => latest.filter((l) => l.address === address);
