import { building } from '$app/environment';
import { dropOldPasses } from './adminDoor';
import { dropAlarmsBefore } from './alarm';
import { backUpAgain } from './backup';
import { lockFiles } from './cloudCare';
import { dropRefusedBefore } from './firewall';
import { tidyHomes } from './homenet';
import { tidyIncidents } from './incidents';
import { dropOldCodes } from './ownEmail';
import { dropEventsBefore, note } from './securityLog';
import { dropOldSessions } from './sessions';
import { tidySlack } from './slack/store';
import { getDb, logAudit } from './telebeyStore';
import { addRingKey, newestKey, sealAgain } from './vault';

/** Throws away what is no longer needed, a little after the start and then every hour. */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Long enough to find out how somebody got in, which often comes out months later. What belongs to an incident stays longer. */
const KEEP_EVENTS = 180 * DAY;

/** Every secret in the database that is locked by itself: table, whose it is, column, what for, and how it is known. */
const SECRETS: [string, string, string, string, (id: string) => string][] = [
  ['telebey_subscribers', 'imsi', 'k', 'sim keys', (id) => `${id} k`],
  ['telebey_subscribers', 'imsi', 'opc', 'sim keys', (id) => `${id} opc`],
  ['telebey_sims', 'iccid', 'activation_code', 'esim codes', (id) => id],
  ['telebey_admin_factors', 'id', 'secret', 'admin code apps', (id) => id],
  ['telebey_suppliers', 'id', 'secrets', 'supplier keys', (id) => id]
];

/** Locks what is from before the lock, and puts the newest key of the keyring on the rest. */
export async function lockSecrets(): Promise<number> {
  const db = await getDb();
  let done = 0;
  for (const [table, id, column, purpose, about] of SECRETS) {
    const { rows } = await db.execute({ sql: `SELECT ${id} AS id, ${column} AS value FROM ${table} WHERE ${column} <> '' AND ${column} NOT LIKE ?`, args: [`tb1:${newestKey()}:%`] });
    for (const r of rows) {
      try {
        const next = sealAgain(purpose, String(r.value), about(String(r.id)));
        // Not when somebody changed it in the meantime.
        if (next) done += (await db.execute({ sql: `UPDATE ${table} SET ${column} = ? WHERE ${id} = ? AND ${column} = ?`, args: [next, r.id, r.value] })).rowsAffected;
      } catch (err) {
        await note('data.damaged', { target: `${purpose} ${r.id}`, details: { why: err instanceof Error ? err.message : '' } });
      }
    }
  }
  return done;
}

/** Locks everything with a new key. Fields and files follow in the background, the database the next time the site starts. */
export async function changeKey(): Promise<void> {
  addRingKey();
  await logAudit('admin', 'NEW_KEY', 'vault', newestKey());
  void lockSecrets().then(lockFiles).catch((err) => console.error('[care]', err));
  // The keyring in the backups doesn't have it yet, so what is locked with it from now on couldn't be opened.
  await backUpAgain();
}

const JOBS: ((old: string) => Promise<unknown>)[] = [
  lockSecrets, dropOldSessions, dropOldCodes, dropOldPasses, tidyIncidents, dropEventsBefore, dropAlarmsBefore, dropRefusedBefore, tidyHomes, tidySlack
];
/** When one of them goes wrong, the others still go on. */
export async function clean(): Promise<void> {
  const old = new Date(Date.now() - KEEP_EVENTS).toISOString();
  for (const job of JOBS) await job(old).catch((err) => console.error('[care]', err));
}

let started = false;
export function startCare(): void {
  if (building || started) return;
  started = true;
  const go = () => void clean();
  setTimeout(go, 45_000).unref();
  setInterval(go, HOUR).unref();
}
