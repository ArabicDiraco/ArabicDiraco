import { createHash } from 'node:crypto';
import type { InStatement } from '@libsql/client';
import { endAllSessions } from './appSession';
import { forgetHomeNetUser } from './homenetStore';
import { socialDb } from './socialStore';
import { ensureSiteSchema, isTursoConfigured } from './turso';

/**
 * Deletes what this website keeps about a member. The login itself (AUTHENTIC or the central DIRACO account) belongs to
 * another service and stays. Logins from before the deletion stop working: the app's token and the AUTHENTIC cookie are
 * not in a database, so without the note in `site_deleted_accounts` they would bring the profile back.
 */

const NOTE = `CREATE TABLE IF NOT EXISTS site_deleted_accounts (user_hash TEXT PRIMARY KEY, deleted_at INTEGER NOT NULL)`;

/** Tables with a `user_id` whose rows go. A new table with data of members must be added here; the test looks for it. */
export const MEMBER_TABLES = [
  'site_profiles',
  'site_username_history',
  'user_preferences',
  'site_watchlist',
  'site_likes',
  'site_saves',
  'site_diraco_bank_accounts',
  'site_diraco_app_orders',
  'chat_members',
  'auth_sessions'
];

const hash = (userId: string) => createHash('sha256').update(userId).digest('hex');

/** Safe to run again when it stopped halfway: the note, which ends the login, is written together with the last step. */
export async function deleteAccount(userId: string, now = Date.now()): Promise<void> {
  if (isTursoConfigured()) {
    await ensureSiteSchema();
    await endAllSessions(userId);
  }
  await forgetHomeNetUser(userId);

  const db = socialDb();
  await db.execute(NOTE);
  const found = await db.execute("SELECT name FROM sqlite_master WHERE type = 'table'");
  const tables = new Set(found.rows.map((r) => String((r as unknown as { name: string }).name)));

  const steps: InStatement[] = [];
  if (tables.has('chat_messages')) {
    // A conversation is always between two people, and it isn't shown any more once one of them has no profile.
    const mine = 'SELECT conversation_id FROM chat_members WHERE user_id = ?';
    steps.push(
      { sql: `DELETE FROM chat_messages WHERE conversation_id IN (${mine})`, args: [userId] },
      { sql: `DELETE FROM chat_conversations WHERE id IN (${mine})`, args: [userId] },
      { sql: `DELETE FROM chat_members WHERE conversation_id IN (${mine})`, args: [userId] }
    );
  }
  // How often something was shared stays, without the name.
  if (tables.has('site_shares')) steps.push({ sql: 'UPDATE site_shares SET user_id = NULL WHERE user_id = ?', args: [userId] });
  for (const table of MEMBER_TABLES) {
    if (tables.has(table)) steps.push({ sql: `DELETE FROM ${table} WHERE user_id = ?`, args: [userId] });
  }
  steps.push({
    sql: `INSERT INTO site_deleted_accounts (user_hash, deleted_at) VALUES (?, ?)
          ON CONFLICT(user_hash) DO UPDATE SET deleted_at = excluded.deleted_at`,
    args: [hash(userId), now]
  });
  await db.batch(steps, 'write');
}

/** True for a login that is older than the deletion of the account. Logging in again starts a new account. */
export async function loginWasDeleted(userId: string, loggedInAt: number): Promise<boolean> {
  try {
    const db = socialDb();
    await db.execute(NOTE);
    const res = await db.execute({ sql: 'SELECT deleted_at FROM site_deleted_accounts WHERE user_hash = ?', args: [hash(userId)] });
    const row = res.rows[0] as unknown as { deleted_at: number } | undefined;
    return !!row && loggedInAt <= Number(row.deleted_at);
  } catch {
    // Without a database nothing of the account can come back either.
    return false;
  }
}
