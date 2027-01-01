import { randomInt, timingSafeEqual } from 'node:crypto';
import type { Client, InValue } from '@libsql/client';
import ar from '$lib/i18n/ar.json';
import { openDb } from './db';
import { tooManyBy, TOO_MANY } from './limit';
import { mailOn, sendMail } from './mail';
import { note } from './securityLog';
import { fingerprint } from './vault';

/**
 * Which email address is whose, for sure. Other people give things to an address: a shared folder, or a SIM that Admin hands
 * out. AUTHENTIC passes an address on without saying whether it was checked, so somebody could sign in with the address of
 * somebody else. That is why they first type a code that we mail to it. Until then an address opens nothing.
 *
 * Without email on this server no code can be sent. Then an address belongs to the first account that signs in with it.
 */

export type Member = Pick<App.SessionUser, 'id' | 'email' | 'sure'>;
export interface Owned { userId: string; userEmail: string }

const MADE_UP = /@authentic\.local$/i;
const isEmail = (text: string): boolean => text.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text) && !MADE_UP.test(text);
/** Set this only when AUTHENTIC itself makes sure that an address belongs to the person. */
const checkedByAuthentic = (): boolean => process.env.AUTHENTIC_EMAIL_CHECKED?.trim() === 'true';

export async function emailTables(client: Client): Promise<void> {
  await client.batch(
    [
      'CREATE TABLE IF NOT EXISTS telebey_emails (email TEXT PRIMARY KEY, user_id TEXT NOT NULL, how TEXT NOT NULL, confirmed_at TEXT NOT NULL)',
      'CREATE INDEX IF NOT EXISTS telebey_emails_user ON telebey_emails (user_id)',
      'CREATE TABLE IF NOT EXISTS telebey_email_codes (user_id TEXT PRIMARY KEY, email TEXT NOT NULL, code TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, sent_at TEXT NOT NULL)'
    ],
    'write'
  );
}
let ready: Promise<void> | null = null;
async function run(sql: string, args: InValue[]) {
  const client = await openDb();
  await (ready ??= emailTables(client).catch((err) => {
    ready = null;
    throw err;
  }));
  return client.execute({ sql, args });
}

/** Whether an address is somebody's, as part of a question to the database. */
export const sureSql = (userId: string, email: string): string =>
  `EXISTS (SELECT 1 FROM telebey_emails e WHERE e.email = ${email} AND e.user_id = ${userId}${mailOn() ? " AND e.how != 'first'" : ''})`;

export const isSure = async (userId: string, email: string): Promise<boolean> => !!(await run(`SELECT ${sureSql('?1', '?2')} AS sure`, [userId, email])).rows[0]?.sure;

/** For looking up what belongs to somebody. Something without an owner goes by email address, once that is theirs for sure. */
export const ownedBy = (user: Member): Owned => ({ userId: user.id, userEmail: user.sure ? user.email : '' });

const save = (email: string, userId: string, how: string) =>
  run(
    `INSERT INTO telebey_emails (email, user_id, how, confirmed_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(email) DO UPDATE SET user_id = excluded.user_id, how = excluded.how, confirmed_at = excluded.confirmed_at`,
    [email, userId, how, new Date().toISOString()]
  );

/** When somebody signs in. Returns whether their address is theirs for sure. */
export async function startEmail(user: { id: string; email: string }, address: string): Promise<boolean> {
  const email = user.email;
  if (!isEmail(email)) return false;
  const now = (await run(`SELECT user_id, how, ${sureSql('?1', '?2')} AS sure FROM telebey_emails WHERE email = ?2`, [user.id, email])).rows[0];
  if (now?.sure) return true;
  if (now && now.user_id !== user.id) {
    void note('member.email-taken', { who: user.id, address, details: { 'other account': String(now.user_id) } });
    if (!checkedByAuthentic()) return false;
  }
  if (!checkedByAuthentic() && mailOn()) return false;
  await save(email, user.id, checkedByAuthentic() ? 'authentic' : 'first');
  return true;
}

export const emailState = (user: App.SessionUser) => ({ email: isEmail(user.email) ? user.email : '', sure: user.sure, canConfirm: !user.sure && mailOn() && isEmail(user.email) });

const LASTS = 15 * 60_000;
const TRIES = 5;
const hashOf = (userId: string, email: string, code: string) => fingerprint('email codes', `${userId} ${email} ${code}`);

/** Mails a code of six numbers. The one before stops working. */
export async function sendCode(user: App.SessionUser, lang: 'en' | 'ar'): Promise<void> {
  if (!emailState(user).canConfirm) throw new Error('Your email address can’t be confirmed right now.');
  // For one account, and for one address however many accounts say that it is theirs.
  if (tooManyBy(user.id, 'email code', 5) || tooManyBy(user.email, 'email code', 10, 24)) throw new Error(TOO_MANY);
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await run(
    `INSERT INTO telebey_email_codes (user_id, email, code, tries, sent_at) VALUES (?, ?, ?, 0, ?)
      ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, code = excluded.code, tries = 0, sent_at = excluded.sent_at`,
    [user.id, user.email, hashOf(user.id, user.email, code), new Date().toISOString()]
  );
  const say = (text: string) => (lang === 'ar' ? ((ar as Record<string, string>)[text] ?? text) : text);
  try {
    await sendMail(user.email, say('Your Telebey code'), `${say('Type this code on Telebey to confirm your email address:')}\n\n${code}\n\n${say('It works for 15 minutes. Didn’t you ask for it? Then you don’t have to do anything. Never give it to somebody else.')}\n\nTelebey`);
  } catch (err) {
    console.error('[mail]', err instanceof Error ? err.message : err);
    throw new Error('We couldn’t send the email. Try again later.');
  }
}

export async function checkCode(user: App.SessionUser, typed: string, address: string): Promise<void> {
  const code = typed.replace(/\D/g, '');
  // Counted before it is compared, so trying many at once doesn't help.
  const row = (await run('UPDATE telebey_email_codes SET tries = tries + 1 WHERE user_id = ? AND email = ? AND tries < ? AND sent_at > ? RETURNING code, tries', [
    user.id, user.email, TRIES, new Date(Date.now() - LASTS).toISOString()
  ])).rows[0];
  if (!row) throw new Error('That code has ended. Send a new one.');
  if (!timingSafeEqual(Buffer.from(String(row.code)), Buffer.from(hashOf(user.id, user.email, code)))) {
    if (Number(row.tries) >= TRIES) void note('member.email-guess', { who: user.id, address });
    throw new Error('That isn’t the code. Look in the newest email.');
  }
  await run('DELETE FROM telebey_email_codes WHERE user_id = ?', [user.id]);
  await save(user.email, user.id, 'code');
  void note('member.email', { who: user.id, address });
}

export const dropOldCodes = () => run('DELETE FROM telebey_email_codes WHERE sent_at < ?', [new Date(Date.now() - LASTS).toISOString()]);

/** When an account is deleted. */
export async function forgetEmails(userIds: string[], email = ''): Promise<void> {
  for (const id of userIds) {
    await run('DELETE FROM telebey_emails WHERE user_id = ?', [id]);
    await run('DELETE FROM telebey_email_codes WHERE user_id = ?', [id]);
  }
  if (email) await run('DELETE FROM telebey_emails WHERE email = ?', [email]);
}
