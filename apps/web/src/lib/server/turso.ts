import { createClient, type Client } from '@libsql/client';

let client: Client | null = null;
let schemaPromise: Promise<void> | null = null;

export function isTursoConfigured(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);
}

export function getTurso(): Client {
  if (client) return client;

  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url || !authToken) {
    throw new Error('Turso is not configured. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.');
  }

  client = createClient({ url, authToken });
  return client;
}

export async function ensureSiteSchema(): Promise<void> {
  if (!isTursoConfigured()) return;
  if (!schemaPromise) {
    schemaPromise = applySchema().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  await schemaPromise;
}

async function applySchema(): Promise<void> {
  const db = getTurso();
  const statements = [
    `CREATE TABLE IF NOT EXISTS site_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      avatar_url TEXT,
      bio TEXT,
      email_confirmed INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS site_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      user_agent TEXT,
      ip TEXT,
      FOREIGN KEY (user_id) REFERENCES site_users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS site_preferences (
      user_id TEXT PRIMARY KEY,
      autoplay_media INTEGER NOT NULL DEFAULT 1,
      personalized_recommendations INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (user_id) REFERENCES site_users(id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_site_sessions_user ON site_sessions(user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_site_sessions_expires ON site_sessions(expires_at)`
  ];

  for (const sql of statements) {
    await db.execute(sql);
  }
}
