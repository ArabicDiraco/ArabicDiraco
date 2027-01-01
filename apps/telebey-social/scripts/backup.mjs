#!/usr/bin/env node
/**
 * Makes a backup, checks it and brings it to the buckets.
 *
 *   node scripts/backup.mjs                          once
 *   node scripts/backup.mjs --every                  again and again, every BACKUP_INTERVAL_SECONDS. The backup container does this.
 *   node scripts/backup.mjs --restore <from> <to>    puts one back. <from> is a file, or singapore:<name>, stockholm:<name>, frankfurt:<name>.
 *                                                    Stop the chatbot first.
 */
import { dirname, resolve } from 'node:path';
import { backupStatus, dropOldBackups, makeBackup, restoreBackup, sendBackups } from '../src/lib/backup.mjs';
import { getDbPath, initDb } from '../src/lib/db.mjs';
import { openVault } from '../src/lib/vault.mjs';

process.umask(0o077);
const [what, from, to] = process.argv.slice(2);

if (what === '--restore') {
  if (!from) {
    console.error('Which backup? node scripts/backup.mjs --restore <file, or singapore:name> [database]');
    process.exit(1);
  }
  const target = resolve(to || getDbPath());
  openVault(dirname(target));
  const { messages, old } = await restoreBackup(from, target);
  console.log(`[backup] ${messages} messages are back in ${target}.${old ? ` What was there before is in ${old}.` : ''}`);
  process.exit(0);
}

const once = async () => {
  const { file, bytes, messages } = await makeBackup();
  console.log(`[backup] ${file}: ${messages} messages, ${bytes} bytes, checked`);
};
initDb();
if (what !== '--every') {
  await once();
  await sendBackups();
  dropOldBackups();
  process.exit(backupStatus().last[0]?.error ? 1 : 0);
}

const MINUTE = 60_000;
/** Looks every few minutes: so a copy that somebody made in Admin gets to the buckets too, and a bucket that was away gets it later. */
for (;;) {
  try {
    const { lastGood } = backupStatus();
    const seconds = Math.max(300, Number(process.env.BACKUP_INTERVAL_SECONDS) || 86_400);
    if (!lastGood || Date.now() - Date.parse(lastGood.at) >= seconds * 1000) await once();
    await sendBackups();
    dropOldBackups();
  } catch (err) {
    console.error('[backup]', err instanceof Error ? err.message : err);
  }
  await new Promise((done) => setTimeout(done, 5 * MINUTE));
}
