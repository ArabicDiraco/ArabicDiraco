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
  // Website data only. Identities, passwords and sign-in belong to the central auth platform;
  // user_id is always the central user id. Tables of the former local login (site_users,
  // site_sessions, site_preferences) are no longer used and are left as they are.
  const statements = [
    `CREATE TABLE IF NOT EXISTS auth_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      user_json TEXT NOT NULL,
      validated_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      user_agent TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS user_preferences (
      user_id TEXT PRIMARY KEY,
      autoplay_media INTEGER NOT NULL DEFAULT 1,
      personalized_recommendations INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at)`
  ];

  for (const sql of statements) {
    await db.execute(sql);
  }
}
