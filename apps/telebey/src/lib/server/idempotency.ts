import { createHash } from 'node:crypto';
import { getDb } from './telebeyStore';

/**
 * Financial & provisioning Idempotency-Key store (OWASP API6).
 * Ensures retried order / activation requests with the same Idempotency-Key
 * never create duplicate orders or double-charge customers, and returns 409
 * if the same key is reused with a different request payload.
 */

const KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;
const TTL_MS = 24 * 60 * 60 * 1000;

let ready: Promise<unknown> | null = null;

async function ensureTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_idempotency (
          scope TEXT NOT NULL,
          user_id TEXT NOT NULL,
          idem_key TEXT NOT NULL,
          request_hash TEXT NOT NULL,
          status_code INTEGER NOT NULL,
          response_json TEXT NOT NULL,
          created_at TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          PRIMARY KEY (scope, user_id, idem_key)
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_idempotency_exp ON telebey_idempotency (expires_at)'
      ],
      'write'
    )
    .catch((err) => {
      ready = null;
      throw err;
    });
  await ready;
  return db;
}

export function validateIdempotencyKey(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!KEY_PATTERN.test(trimmed)) {
    throw new Error('Idempotency-Key must be 8 to 128 characters (letters, digits, ., _, :, -).');
  }
  return trimmed;
}

function fingerprint(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload ?? null)).digest('hex');
}

export type IdempotencyLookup =
  | { hit: false; hash: string }
  | { hit: true; conflict: true }
  | { hit: true; conflict: false; statusCode: number; body: unknown };

export async function checkIdempotency(
  scope: string,
  userId: string,
  key: string,
  payload: unknown
): Promise<IdempotencyLookup> {
  const db = await ensureTable();
  const hash = fingerprint(payload);
  const nowIso = new Date().toISOString();

  // Opportunistic expired-row cleanup
  void db.execute({ sql: 'DELETE FROM telebey_idempotency WHERE expires_at < ?', args: [nowIso] }).catch(() => {});

  const res = await db.execute({
    sql: 'SELECT request_hash, status_code, response_json FROM telebey_idempotency WHERE scope = ? AND user_id = ? AND idem_key = ? AND expires_at >= ?',
    args: [scope, userId, key, nowIso]
  });
  const row = res.rows[0];
  if (!row) return { hit: false, hash };

  if (String(row.request_hash) !== hash) {
    return { hit: true, conflict: true };
  }

  return {
    hit: true,
    conflict: false,
    statusCode: Number(row.status_code),
    body: JSON.parse(String(row.response_json))
  };
}

export async function storeIdempotency(
  scope: string,
  userId: string,
  key: string,
  requestHash: string,
  statusCode: number,
  body: unknown
): Promise<void> {
  const db = await ensureTable();
  const now = Date.now();
  await db.execute({
    sql: `INSERT OR REPLACE INTO telebey_idempotency
      (scope, user_id, idem_key, request_hash, status_code, response_json, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      scope,
      userId,
      key,
      requestHash,
      statusCode,
      JSON.stringify(body),
      new Date(now).toISOString(),
      new Date(now + TTL_MS).toISOString()
    ]
  });
}
