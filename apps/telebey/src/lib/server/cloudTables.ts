import type { Client, InValue, ResultSet, Row } from '@libsql/client';
import { addColumns } from './db';
import { getDb } from './telebeyStore';

let ready: Promise<void> | null = null;

/** The database, with every table of Telebey Cloud in it. */
export async function cloudDb(): Promise<Client> {
  const client = await getDb();
  await (ready ??= init(client).catch((err) => {
    ready = null;
    throw err;
  }));
  return client;
}

export const all = async (sql: string, args: InValue[] = []): Promise<Row[]> => (await (await cloudDb()).execute({ sql, args })).rows;
export const run = async (sql: string, args: InValue[] = []): Promise<ResultSet> => (await cloudDb()).execute({ sql, args });
/** All of them or none. */
export const together = async (...jobs: [string, InValue[]][]): Promise<void> => {
  await (await cloudDb()).batch(jobs.map(([sql, args]) => ({ sql, args })), 'write');
};
export const now = (): string => new Date().toISOString();
export const flag = (value: unknown): boolean => Boolean(Number(value ?? 0));

async function init(client: Client): Promise<void> {
  await client.batch(
    [
      `CREATE TABLE IF NOT EXISTS telebey_cloud_folders (
        id TEXT PRIMARY KEY,
        hash TEXT UNIQUE NOT NULL,
        parent_hash TEXT NOT NULL DEFAULT '0',
        name TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        owner_email TEXT NOT NULL DEFAULT '',
        owner_name TEXT NOT NULL DEFAULT '',
        trashed INTEGER NOT NULL DEFAULT 0,
        starred INTEGER NOT NULL DEFAULT 0,
        is_shared INTEGER NOT NULL DEFAULT 0,
        public_enabled INTEGER NOT NULL DEFAULT 0,
        password_hash TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_files (
        id TEXT PRIMARY KEY,
        hash TEXT UNIQUE NOT NULL,
        folder_hash TEXT NOT NULL DEFAULT '0',
        name TEXT NOT NULL,
        storage_name TEXT NOT NULL,
        mime TEXT NOT NULL DEFAULT 'application/octet-stream',
        ext TEXT NOT NULL DEFAULT '',
        file_type TEXT NOT NULL DEFAULT 'other',
        size_bytes INTEGER NOT NULL DEFAULT 0,
        owner_id TEXT NOT NULL,
        owner_email TEXT NOT NULL DEFAULT '',
        owner_name TEXT NOT NULL DEFAULT '',
        trashed INTEGER NOT NULL DEFAULT 0,
        starred INTEGER NOT NULL DEFAULT 0,
        is_shared INTEGER NOT NULL DEFAULT 0,
        public_enabled INTEGER NOT NULL DEFAULT 0,
        password_hash TEXT NOT NULL DEFAULT '',
        downloads INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_shares (
        id TEXT PRIMARY KEY,
        item_type TEXT NOT NULL,
        item_hash TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        shared_with_email TEXT NOT NULL,
        permission TEXT NOT NULL DEFAULT 'view',
        created_at TEXT NOT NULL,
        UNIQUE(item_type, item_hash, shared_with_email)
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        user_email TEXT NOT NULL,
        from_name TEXT NOT NULL DEFAULT '',
        item_type TEXT NOT NULL DEFAULT '',
        item_hash TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL,
        is_read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_api_keys (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        user_email TEXT NOT NULL DEFAULT '',
        user_name TEXT NOT NULL DEFAULT '',
        key_prefix TEXT NOT NULL,
        key_hash TEXT UNIQUE NOT NULL,
        blocked INTEGER NOT NULL DEFAULT 0,
        requests INTEGER NOT NULL DEFAULT 0,
        last_used_at TEXT,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_api_logs (
        id TEXT PRIMARY KEY,
        key_id TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        ip_address TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_banned_users (
        user_id TEXT PRIMARY KEY,
        user_email TEXT NOT NULL DEFAULT '',
        reason TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_file_versions (
        id TEXT PRIMARY KEY,
        file_hash TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        version_num INTEGER NOT NULL,
        storage_name TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        mime TEXT NOT NULL DEFAULT 'application/octet-stream',
        uploaded_by TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_file_requests (
        id TEXT PRIMARY KEY,
        hash TEXT UNIQUE NOT NULL,
        owner_id TEXT NOT NULL,
        owner_email TEXT NOT NULL DEFAULT '',
        owner_name TEXT NOT NULL DEFAULT '',
        folder_hash TEXT NOT NULL DEFAULT '0',
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        password_hash TEXT NOT NULL DEFAULT '',
        deadline TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        uploads_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_comments (
        id TEXT PRIMARY KEY,
        file_hash TEXT NOT NULL,
        author_id TEXT NOT NULL,
        author_name TEXT NOT NULL DEFAULT '',
        author_email TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_activity (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        actor_name TEXT NOT NULL DEFAULT '',
        action TEXT NOT NULL,
        item_type TEXT NOT NULL DEFAULT 'file',
        item_hash TEXT NOT NULL DEFAULT '',
        item_name TEXT NOT NULL DEFAULT '',
        details TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_wireless_sessions (
        id TEXT PRIMARY KEY,
        token TEXT UNIQUE NOT NULL,
        owner_id TEXT NOT NULL,
        owner_email TEXT NOT NULL DEFAULT '',
        owner_name TEXT NOT NULL DEFAULT '',
        folder_hash TEXT NOT NULL DEFAULT '0',
        label TEXT NOT NULL DEFAULT 'Phone upload',
        uploads_count INTEGER NOT NULL DEFAULT 0,
        expires_at TEXT NOT NULL,
        revoked INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_upload_sessions (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        owner_email TEXT NOT NULL DEFAULT '',
        owner_name TEXT NOT NULL DEFAULT '',
        folder_hash TEXT NOT NULL DEFAULT '0',
        file_name TEXT NOT NULL,
        mime TEXT NOT NULL DEFAULT 'application/octet-stream',
        ext TEXT NOT NULL DEFAULT '',
        total_bytes INTEGER NOT NULL DEFAULT 0,
        uploaded_bytes INTEGER NOT NULL DEFAULT 0,
        source TEXT NOT NULL DEFAULT 'web',
        source_ref TEXT NOT NULL DEFAULT '',
        actor_name TEXT NOT NULL DEFAULT '',
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_share_rules (
        item_type TEXT NOT NULL,
        item_hash TEXT NOT NULL,
        expires_at TEXT,
        max_downloads INTEGER,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (item_type, item_hash)
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_ai_models (
        id TEXT PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        publisher TEXT NOT NULL DEFAULT 'CA7',
        published INTEGER NOT NULL DEFAULT 1,
        summary TEXT NOT NULL,
        task TEXT NOT NULL DEFAULT 'other',
        framework TEXT NOT NULL DEFAULT 'other',
        base_model TEXT NOT NULL DEFAULT '',
        version TEXT NOT NULL DEFAULT 'v1.0',
        stage TEXT NOT NULL DEFAULT 'production',
        license TEXT NOT NULL DEFAULT 'Apache-2.0',
        size_bytes INTEGER NOT NULL DEFAULT 0,
        downloads INTEGER NOT NULL DEFAULT 0,
        tags_json TEXT NOT NULL DEFAULT '[]',
        metrics_json TEXT NOT NULL DEFAULT '[]',
        install_command TEXT NOT NULL DEFAULT '',
        download_url TEXT NOT NULL DEFAULT '',
        model_card TEXT NOT NULL DEFAULT '',
        owner_id TEXT NOT NULL DEFAULT 'system',
        cloud_file_hash TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_cloud_datasets (
        id TEXT PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        publisher TEXT NOT NULL DEFAULT 'CA7',
        published INTEGER NOT NULL DEFAULT 1,
        summary TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'other',
        format TEXT NOT NULL DEFAULT 'csv',
        version TEXT NOT NULL DEFAULT 'v1.0',
        license TEXT NOT NULL DEFAULT 'CC-BY-4.0',
        row_count INTEGER NOT NULL DEFAULT 0,
        column_count INTEGER NOT NULL DEFAULT 0,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        downloads INTEGER NOT NULL DEFAULT 0,
        tags_json TEXT NOT NULL DEFAULT '[]',
        schema_columns_json TEXT NOT NULL DEFAULT '[]',
        sample_data TEXT NOT NULL DEFAULT '',
        download_url TEXT NOT NULL DEFAULT '',
        dataset_card TEXT NOT NULL DEFAULT '',
        owner_id TEXT NOT NULL DEFAULT 'system',
        cloud_file_hash TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    ],
    'write'
  );

  // Added after the first version. `result` keeps the answer of a finished upload, for a phone that never got it.
  // `thumb_bytes` is the size of the small picture for lists, and 0 when there is none. `taken_at` is when a photo was taken, as the phone says.
  await addColumns(client, 'telebey_cloud_files', { thumb_bytes: 'INTEGER NOT NULL DEFAULT 0', taken_at: "TEXT NOT NULL DEFAULT ''" });
  await addColumns(client, 'telebey_cloud_share_rules', { token: "TEXT NOT NULL DEFAULT ''", used: 'INTEGER NOT NULL DEFAULT 0' });
  await addColumns(client, 'telebey_cloud_notifications', { user_id: 'TEXT' });
  await addColumns(client, 'telebey_cloud_file_requests', { shown_name: "TEXT NOT NULL DEFAULT ''" });
  await addColumns(client, 'telebey_cloud_upload_sessions', { actor_id: "TEXT NOT NULL DEFAULT ''", result: "TEXT NOT NULL DEFAULT ''", taken_at: "TEXT NOT NULL DEFAULT ''" });

  await client.batch(
    [
      'CREATE INDEX IF NOT EXISTS idx_cloud_folders_owner ON telebey_cloud_folders(owner_id, parent_hash, trashed)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_files_owner ON telebey_cloud_files(owner_id, folder_hash, trashed)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_shares_email ON telebey_cloud_shares(shared_with_email)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_notes_email ON telebey_cloud_notifications(user_email, is_read)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_notes_user ON telebey_cloud_notifications(user_id, is_read)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_versions_hash ON telebey_cloud_file_versions(file_hash, version_num DESC)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_versions_owner ON telebey_cloud_file_versions(owner_id)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_activity_owner ON telebey_cloud_activity(owner_id, created_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_comments_hash ON telebey_cloud_comments(file_hash, created_at ASC)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_requests_owner ON telebey_cloud_file_requests(owner_id, created_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_uploads_owner ON telebey_cloud_upload_sessions(owner_id, expires_at)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_rules_token ON telebey_cloud_share_rules(token)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_models_framework ON telebey_cloud_ai_models(published, framework, downloads DESC)',
      'CREATE INDEX IF NOT EXISTS idx_cloud_datasets_source ON telebey_cloud_datasets(published, source, downloads DESC)'
    ],
    'write'
  );
}
