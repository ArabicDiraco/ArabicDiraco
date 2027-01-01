import { isIP } from 'node:net';
import type { Client } from '@libsql/client';
import { addColumns, openDb } from './db';
import { visitor } from './limit';
import { listEvents, note } from './securityLog';
import { logAudit } from './telebeyStore';

/**
 * Addresses that can't come in: the ones Admin shut out, and the ones the server shut out by itself. Members always get through and
 * signing in stays open, because many phones share one address.
 *
 * The server holds itself back. It leaves an address alone when visitors can make theirs up or when an administrator works there, and it
 * stops when there are too many at once. That is either an attack from everywhere or a mistake of ours, and then a person has to look.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MOST_AT_ONCE = 30;
const SPAN = 10 * MINUTE;
/** The first time, the second time within a week, and from then on. */
const HOURS = [1, 24, 168];

interface Shut { until: number | null; why: string; by: 'firewall' | 'admin'; at: string }
/** `until` is null for good. */
const shutOut = new Map<string, Shut>();
const administrators = new Map<string, number>();
let byItself: number[] = [];
/** With ADDRESS_HEADER they come from the proxy. Without it, the first visitor from outside shows how it is. */
let sure: boolean | null = process.env.ADDRESS_HEADER ? true : null;

const iso = (time = Date.now()): string => new Date(time).toISOString();

let ready: Promise<unknown> | null = null;
async function db(): Promise<Client> {
  const client = await openDb();
  await (ready ??= (async () => {
    await client.execute('CREATE TABLE IF NOT EXISTS telebey_firewall (address TEXT PRIMARY KEY, why TEXT NOT NULL, until TEXT, created_at TEXT NOT NULL)');
    await addColumns(client, 'telebey_firewall', { shut_by: "TEXT NOT NULL DEFAULT 'admin'" });
  })().catch((err) => {
    ready = null;
    throw err;
  }));
  return client;
}

async function save(address: string, s: Shut): Promise<void> {
  shutOut.set(address, s);
  await (await db()).execute({
    sql: `INSERT INTO telebey_firewall (address, why, until, created_at, shut_by) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(address) DO UPDATE SET why = excluded.why, until = excluded.until, created_at = excluded.created_at, shut_by = excluded.shut_by`,
    args: [address, s.why, s.until === null ? null : iso(s.until), s.at, s.by]
  });
}

/** Who was shut out before a restart still is. */
export async function startShutOut(): Promise<void> {
  const client = await db();
  await client.execute({ sql: 'DELETE FROM telebey_firewall WHERE until < ?', args: [iso()] });
  for (const r of (await client.execute('SELECT * FROM telebey_firewall')).rows) {
    shutOut.set(String(r.address), { until: r.until ? Date.parse(String(r.until)) : null, why: String(r.why), by: r.shut_by === 'firewall' ? 'firewall' : 'admin', at: String(r.created_at) });
  }
}

export function isShutOut(address: string): boolean {
  const found = shutOut.get(address);
  if (!found) return false;
  if (found.until === null || found.until > Date.now()) return true;
  shutOut.delete(address);
  return false;
}

/** Whether visitors from outside can make up their address. Null: nobody came yet. */
export const sureOfAddresses = (): boolean | null => sure;
export const nowSure = (value: boolean): void => void (sure = value);

/** Shutting out somebody who has to solve the problem makes it worse. */
export function administratorAt(address: string): void {
  if (!address) return;
  const now = Date.now();
  if (administrators.size > 500) for (const [k, until] of administrators) if (until < now) administrators.delete(k);
  administrators.set(address, now + 12 * HOUR);
}

/** For a while, and longer every time. Gives back what somebody can read about it in the incident. */
export async function shutByItself(address: string, why: string): Promise<{ done: boolean; text: string }> {
  const not = (because: string) => ({ done: false, text: `${address} wasn’t shut out, because ${because}.` });
  const now = Date.now();
  if (sure === null) return not('nobody from outside came yet, so it isn’t clear whether addresses here are real');
  if (!sure) return not('visitors can make up their address here. Set ADDRESS_HEADER');
  if (!isIP(address.replace(/::\/64$/, '::')) || isLocal(address)) return not('it isn’t an address from outside');
  if (isShutOut(address)) return { done: true, text: `${address} was shut out already.` };
  if ((administrators.get(address) ?? 0) > now) return not('an administrator works there');
  byItself = byItself.filter((t) => t > now - SPAN);
  if (byItself.length >= MOST_AT_ONCE) {
    if (byItself.length === MOST_AT_ONCE) void note('firewall.brake', { details: { 'in ten minutes': MOST_AT_ONCE } });
    byItself.push(now);
    return not('too many were shut out at once');
  }
  byItself.push(now);
  // At once. How long follows.
  const s: Shut = { until: now + HOUR, why, by: 'firewall', at: iso(now) };
  shutOut.set(address, s);
  const before = (await listEvents({ kinds: ['firewall.shut'], address, since: iso(now - 7 * DAY), limit: HOURS.length })).length;
  // Many customers behind it, such as with a mobile network? Then never for long.
  const { rows } = await (await db()).execute({ sql: "SELECT COUNT(DISTINCT user_id) AS n FROM telebey_sessions WHERE address = ? AND seen_at > ?", args: [address, iso(now - DAY)] }).catch(() => ({ rows: [] }));
  const hours = Number(rows[0]?.n ?? 0) >= 3 ? HOURS[0] : HOURS[Math.min(before, HOURS.length - 1)];
  // Not when Admin did something else with it in the meantime.
  if (shutOut.get(address) === s) await save(address, { ...s, until: now + hours * HOUR });
  await note('firewall.shut', { address, details: { why, hours } });
  return { done: true, text: `${address} is shut out for ${hours === 1 ? 'an hour' : hours === 24 ? 'a day' : 'a week'}.` };
}

const isLocal = (address: string): boolean => visitor({ request: new Request('http://x'), getClientAddress: () => address }).local;

// ─── Admin ──────────────────────────────────────────────────────────────────

export function listShutOut() {
  const now = Date.now();
  return [...shutOut].filter(([, v]) => v.until === null || v.until > now)
    .map(([address, v]) => ({ address, why: v.why, by: v.by, at: v.at, until: v.until === null ? null : iso(v.until) }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

export async function letIn(address: string): Promise<void> {
  shutOut.delete(address);
  await (await db()).execute({ sql: 'DELETE FROM telebey_firewall WHERE address = ?', args: [address] });
  await logAudit('admin', 'FIREWALL_OPEN', address, 'May come in again');
}

/** `hours` 0 is for good. */
export async function keepOut(raw: string, hours: number, why: string): Promise<string> {
  const typed = raw.trim().replace(/^::ffff:/i, '').replace(/::\/64$/, '::');
  if (!isIP(typed)) throw new Error('Type an internet address, such as 203.0.113.7.');
  const { ip, local } = visitor({ request: new Request('http://x'), getClientAddress: () => typed });
  if (local) throw new Error('That address is inside your own network. Shutting it out could close the site for everybody.');
  const reason = why.trim().slice(0, 200) || 'Shut out in Admin';
  await save(ip, { until: hours > 0 ? Date.now() + Math.min(hours, 24 * 365) * HOUR : null, why: reason, by: 'admin', at: iso() });
  await logAudit('admin', 'FIREWALL_SHUT', ip, reason);
  return ip;
}
