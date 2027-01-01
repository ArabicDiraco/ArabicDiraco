import { building } from '$app/environment';
import { emitCloudEvent } from './cloudEvents';
import { inLine } from './cloudFiles';
import { deleteCloudObject, deleteOwnerObjects, deleteUploadStaging, lockAgain, sweepStaging, thumbName } from './cloudStorage';
import { all, now, run, together } from './cloudTables';
import { newestKey } from './vault';

/** Cleans up what nobody needs any more: uploads that stopped halfway, ended phone codes and old lists. No files of customers. */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const before = (ms: number) => new Date(Date.now() - ms).toISOString();

export async function cleanCloud(): Promise<void> {
  for (const r of await all('SELECT id FROM telebey_cloud_upload_sessions WHERE expires_at <= ?', [now()])) {
    deleteUploadStaging(String(r.id));
    await run('DELETE FROM telebey_cloud_upload_sessions WHERE id = ?', [String(r.id)]);
  }
  const open = new Set((await all('SELECT id FROM telebey_cloud_upload_sessions')).map((r) => String(r.id)));
  sweepStaging(open, Date.now() - HOUR);
  await together(
    ['DELETE FROM telebey_cloud_wireless_sessions WHERE expires_at < ?', [before(7 * DAY)]],
    ['DELETE FROM telebey_cloud_api_logs WHERE created_at < ?', [before(30 * DAY)]],
    ['DELETE FROM telebey_cloud_notifications WHERE is_read = 1 AND created_at < ?', [before(90 * DAY)]],
    ['DELETE FROM telebey_cloud_activity WHERE created_at < ?', [before(365 * DAY)]]
  );
}

/** Whether a customer still has this file. */
export const stillThere = async (storageName: string): Promise<boolean> =>
  (await all('SELECT 1 FROM telebey_cloud_files WHERE storage_name = ?1 UNION ALL SELECT 1 FROM telebey_cloud_file_versions WHERE storage_name = ?1 LIMIT 1', [storageName])).length > 0;

/** How many files still wait for the newest key. */
export async function unlocked(): Promise<number> {
  const [r] = await all("SELECT CASE WHEN EXISTS (SELECT 1 FROM telebey_cloud_settings WHERE key = 'locked_with' AND value = ?) THEN 0 ELSE (SELECT COUNT(*) FROM telebey_cloud_files) + (SELECT COUNT(*) FROM telebey_cloud_file_versions) END AS n", [newestKey()]);
  return Number(r.n);
}

/** Locks files from before the lock, and puts the newest key of the keyring on the others. Once that is done, a file without a lock is refused. */
export async function lockFiles(): Promise<number> {
  const key = newestKey();
  const [mark] = await all("SELECT value FROM telebey_cloud_settings WHERE key = 'locked_with'");
  if (mark?.value === key) return 0;
  const rows = await all('SELECT owner_id, storage_name, thumb_bytes FROM telebey_cloud_files UNION ALL SELECT owner_id, storage_name, 0 FROM telebey_cloud_file_versions');
  for (const r of rows) {
    const owner = String(r.owner_id);
    const name = String(r.storage_name);
    await inLine(owner, async () => {
      await lockAgain(owner, name, key);
      if (Number(r.thumb_bytes)) await lockAgain(owner, thumbName(name), key);
      // It may have been deleted while it was being locked.
      if (!(await stillThere(name))) await deleteCloudObject(owner, name);
    });
  }
  await run("INSERT INTO telebey_cloud_settings (key, value, updated_at) VALUES ('locked_with', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at", [key, now()]);
  if (rows.length) console.info(`[cloud] ${rows.length} files are locked with the newest key.`);
  return rows.length;
}

let started = false;
export function startCloudCare(): void {
  if (building || started) return;
  started = true;
  const lock = () => void lockFiles().catch((err) => console.error('[cloud]', err));
  const clean = () => { lock(); void cleanCloud().catch((err) => console.error('[cloud]', err)); };
  lock();
  setTimeout(clean, 60_000).unref();
  setInterval(clean, HOUR).unref();
}

/** Who has something in Cloud under this email address. */
export async function cloudIds(email: string): Promise<string[]> {
  const rows = await all(
    `SELECT owner_id AS id FROM telebey_cloud_files WHERE lower(owner_email) = ?1
      UNION SELECT owner_id FROM telebey_cloud_folders WHERE lower(owner_email) = ?1
      UNION SELECT owner_id FROM telebey_cloud_file_requests WHERE lower(owner_email) = ?1
      UNION SELECT owner_id FROM telebey_cloud_wireless_sessions WHERE lower(owner_email) = ?1
      UNION SELECT user_id FROM telebey_cloud_api_keys WHERE lower(user_email) = ?1`,
    [email]
  );
  return rows.map((r) => String(r.id));
}

/** For a customer who wants to be deleted: every file, link and message of theirs, and with `email` what others shared with that address. */
export async function deleteCloudOf(ids: string[], email: string): Promise<number> {
  let files = 0;
  for (const id of ids) {
    const names = await all('SELECT storage_name FROM telebey_cloud_files WHERE owner_id = ?1 UNION ALL SELECT storage_name FROM telebey_cloud_file_versions WHERE owner_id = ?1', [id]);
    files += names.length;
    for (const r of await all('SELECT id FROM telebey_cloud_upload_sessions WHERE owner_id = ?1 OR actor_id = ?1', [id])) deleteUploadStaging(String(r.id));
    // First off the list, then out of the storage. The other way round, a link could still lead to a missing file.
    await together(
      ["DELETE FROM telebey_cloud_share_rules WHERE (item_type = 'file' AND item_hash IN (SELECT hash FROM telebey_cloud_files WHERE owner_id = ?1)) OR (item_type = 'folder' AND item_hash IN (SELECT hash FROM telebey_cloud_folders WHERE owner_id = ?1))", [id]],
      ['DELETE FROM telebey_cloud_comments WHERE author_id = ?1 OR file_hash IN (SELECT hash FROM telebey_cloud_files WHERE owner_id = ?1)', [id]],
      ['DELETE FROM telebey_cloud_api_logs WHERE key_id IN (SELECT id FROM telebey_cloud_api_keys WHERE user_id = ?)', [id]],
      ['DELETE FROM telebey_cloud_api_keys WHERE user_id = ?', [id]],
      ['DELETE FROM telebey_cloud_shares WHERE owner_id = ?', [id]],
      ['DELETE FROM telebey_cloud_file_requests WHERE owner_id = ?', [id]],
      ['DELETE FROM telebey_cloud_wireless_sessions WHERE owner_id = ?', [id]],
      ['DELETE FROM telebey_cloud_upload_sessions WHERE owner_id = ?1 OR actor_id = ?1', [id]],
      ['DELETE FROM telebey_cloud_activity WHERE owner_id = ?', [id]],
      ['DELETE FROM telebey_cloud_file_versions WHERE owner_id = ?', [id]],
      ['DELETE FROM telebey_cloud_files WHERE owner_id = ?', [id]],
      ['DELETE FROM telebey_cloud_folders WHERE owner_id = ?', [id]],
      ['DELETE FROM telebey_cloud_banned_users WHERE user_id = ?', [id]],
      ['DELETE FROM telebey_cloud_notifications WHERE user_id = ?', [id]]
    );
    await deleteOwnerObjects(id, names.map((r) => String(r.storage_name)));
    emitCloudEvent(id, { type: 'workspace.changed' });
  }
  if (email) {
    await together(
      ['DELETE FROM telebey_cloud_shares WHERE lower(shared_with_email) = ?', [email]],
      ["DELETE FROM telebey_cloud_notifications WHERE user_email = ?", [email]]
    );
  }
  return files;
}
