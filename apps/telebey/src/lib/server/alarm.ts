import { createHmac } from 'node:crypto';
import type { Client } from '@libsql/client';
import { adminOrigin } from './adminDoor';
import { openDb } from './db';
import { mailOn, sendMail } from './mail';
import { LEVELS, note, type Level } from './securityLog';
import { notifySecurityAlarm, slackHearsAlarms } from './slack/client';

/**
 * Wakes somebody up: by email, in Slack, and by a signed message to another system, such as an on-call service. Admin shows whether every
 * alarm arrived. When a lot happens at once only the first ones go out, because nobody reads a hundred.
 */

const HOUR = 3_600_000;
const MOST_AN_HOUR = 10;
const TRIES = [0, 2_000, 15_000];

export interface Alarm {
  title: string;
  level: Level;
  /** What the server did about it already. */
  done?: string[];
  /** What a person does now, in this order. */
  todo?: string[];
  incident?: number;
}
export interface Sent { at: string; title: string; place: string; ok: boolean; why: string; incident: number | null }

const setting = (name: string): string => process.env[name]?.trim() ?? '';
const addresses = (): string[] => setting('SECURITY_EMAIL').split(/[\s,;]+/).filter((a) => /^\S+@\S+\.\S+$/.test(a));
function hook(): URL | null {
  const text = setting('SECURITY_WEBHOOK_URL');
  try { return text ? new URL(text) : null; } catch { return null; }
}
const from = (): Level => LEVELS.find((l) => l === setting('SECURITY_ALARM_FROM').toLowerCase()) ?? 'high';
/** Whether this is bad enough to wake somebody up. */
export const loud = (level: Level): boolean => LEVELS.indexOf(level) >= LEVELS.indexOf(from());

export const SLACK = '#incidents in Slack';
export interface Places { mail: string[]; mailWorks: boolean; slack: string; hook: string; from: Level }
export const alarmPlaces = (): Places => ({ mail: addresses(), mailWorks: mailOn(), slack: slackHearsAlarms() ? SLACK : '', hook: hook()?.host ?? '', from: from() });
export const alarmsOn = (): boolean => (addresses().length > 0 && mailOn()) || slackHearsAlarms() || hook() !== null;

let ready: Promise<unknown> | null = null;
async function db(): Promise<Client> {
  const client = await openDb();
  await (ready ??= client.execute(
    "CREATE TABLE IF NOT EXISTS telebey_alarms (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, title TEXT NOT NULL, place TEXT NOT NULL, ok INTEGER NOT NULL, why TEXT NOT NULL DEFAULT '', incident INTEGER)"
  ).catch((err) => {
    ready = null;
    throw err;
  }));
  return client;
}

const pathOf = (incident?: number): string => `/telebey/security${incident ? `?incident=${incident}` : ''}`;
const pageOf = (incident?: number): string => {
  const origin = adminOrigin();
  return origin ? origin.origin + pathOf(incident) : '';
};
/** Lines of plain text. */
function linesOf({ done = [], todo = [] }: Alarm): string[] {
  return [
    ...(done.length ? ['What the server did:', ...done.map((d) => `- ${d}`)] : []),
    ...(done.length && todo.length ? [''] : []),
    ...(todo.length ? ['What you do now:', ...todo.map((t, i) => `${i + 1}. ${t}`)] : [])
  ];
}

async function call(url: URL, alarm: Alarm): Promise<void> {
  const page = pageOf(alarm.incident);
  // Most chat programs show `text` and leave the rest alone.
  const body = JSON.stringify({
    text: [`Telebey alarm: ${alarm.title}`, ...linesOf(alarm), page].filter(Boolean).join('\n'),
    title: alarm.title, level: alarm.level, incident: alarm.incident ?? null, page, at: new Date().toISOString()
  });
  const time = String(Date.now());
  const secret = setting('SECURITY_WEBHOOK_SECRET');
  const headers: Record<string, string> = { 'content-type': 'application/json', 'user-agent': 'telebey' };
  if (secret) headers['x-telebey-signature'] = `t=${time},v1=${createHmac('sha256', secret).update(`${time}.${body}`).digest('hex')}`;
  const res = await fetch(url, { method: 'POST', headers, body, redirect: 'error', signal: AbortSignal.timeout(10_000) });
  await res.body?.cancel();
  if (!res.ok) throw new Error(`It answered ${res.status}.`);
}

async function tryAgain(work: () => Promise<void>): Promise<string> {
  let why = '';
  for (const wait of TRIES) {
    if (wait) await new Promise((ok) => setTimeout(ok, wait).unref());
    try {
      await work();
      return '';
    } catch (err) {
      const e = err as Error & { cause?: Error };
      why = e.name === 'TimeoutError' ? 'No answer in time.' : (e.cause?.message ?? e.message);
    }
  }
  return why || 'It didn’t work.';
}

/** Sends it to every place, and says how that went. Never throws. */
export async function sendAlarm(alarm: Alarm, test = false): Promise<Sent[]> {
  const at = new Date().toISOString();
  const keep = async (place: string, why: string): Promise<Sent> => {
    const sent: Sent = { at, title: alarm.title, place, ok: !why, why, incident: alarm.incident ?? null };
    await (await db()).execute({ sql: 'INSERT INTO telebey_alarms (at, title, place, ok, why, incident) VALUES (?, ?, ?, ?, ?, ?)', args: [at, sent.title, place, why ? 0 : 1, why.slice(0, 300), sent.incident] });
    return sent;
  };
  try {
    if (!test) {
      const { rows } = await (await db()).execute({ sql: "SELECT COUNT(DISTINCT at) AS n FROM telebey_alarms WHERE at > ? AND place <> ''", args: [new Date(Date.now() - HOUR).toISOString()] });
      if (Number(rows[0].n) >= MOST_AN_HOUR) return [await keep('', `Not sent: there were ${MOST_AN_HOUR} in the last hour already.`)];
    }
    const jobs: Promise<Sent>[] = [];
    const page = pageOf(alarm.incident);
    for (const to of addresses()) {
      const lines = linesOf(alarm);
      const text = [alarm.title, ...(lines.length ? ['', ...lines] : []), ...(page ? ['', `Look at it: ${page}`] : []), '', `Telebey, ${at.slice(0, 16).replace('T', ' ')} UTC`].join('\n');
      jobs.push((mailOn() ? tryAgain(() => sendMail(to, `Telebey alarm: ${alarm.title}`, text)) : Promise.resolve('Email is off. Set SMTP_URL and MAIL_FROM.')).then((why) => keep(to, why)));
    }
    if (slackHearsAlarms()) jobs.push(tryAgain(() => notifySecurityAlarm({ ...alarm, todo: alarm.todo ?? [], path: pathOf(alarm.incident) })).then((why) => keep(SLACK, why)));
    const url = hook();
    if (url) jobs.push(tryAgain(() => call(url, alarm)).then((why) => keep(url.host, why)));
    if (!jobs.length) return [await keep('', 'There is nobody to tell. Set SECURITY_EMAIL, or SLACK_CHANNEL_INCIDENTS for Slack.')];
    const all = await Promise.all(jobs);
    const failed = all.filter((s) => !s.ok);
    if (failed.length) await note('alarm.failed', { target: failed.map((s) => s.place).join(', '), details: { title: alarm.title, why: failed[0].why } });
    return all;
  } catch (err) {
    console.error('[alarm]', err);
    return [];
  }
}

export async function lastAlarms(limit = 20): Promise<Sent[]> {
  const { rows } = await (await db()).execute({ sql: 'SELECT * FROM telebey_alarms ORDER BY id DESC LIMIT ?', args: [limit] });
  return rows.map((r) => ({ at: String(r.at), title: String(r.title), place: String(r.place), ok: !!r.ok, why: String(r.why), incident: r.incident === null ? null : Number(r.incident) }));
}
export const dropAlarmsBefore = async (at: string): Promise<unknown> => (await db()).execute({ sql: 'DELETE FROM telebey_alarms WHERE at < ?', args: [at] });
