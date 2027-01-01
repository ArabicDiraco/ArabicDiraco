import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { getDb } from '../telebeyStore';
import { recordWebhookFailure } from '../telemetry';
import { enqueueAsyncJob } from './jobQueue';

/**
 * Centralized Webhook Processing Engine (Section 8):
 * - HMAC-SHA256 signature verification
 * - Timestamp freshness / replay protection (5-minute window)
 * - Event ID duplicate detection
 * - Persistent event storage (sanitized, zero secrets)
 * - Asynchronous job dispatch with retry & dead-letter queue
 */

const REPLAY_WINDOW_SEC = 300;
let ready: Promise<unknown> | null = null;

async function ensureWebhookTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_webhook_events (
          id TEXT PRIMARY KEY,
          source TEXT NOT NULL,
          event_id TEXT NOT NULL,
          event_type TEXT NOT NULL DEFAULT '',
          correlation_id TEXT NOT NULL DEFAULT '',
          payload_hash TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'accepted',
          job_id TEXT NOT NULL DEFAULT '',
          error TEXT NOT NULL DEFAULT '',
          received_at TEXT NOT NULL,
          UNIQUE (source, event_id)
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_webhook_events_source ON telebey_webhook_events (source, received_at DESC)'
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

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length > 0 && bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/** Verifies `X-Webhook-Signature` (`sha256=<hex>`) and optional `X-Webhook-Timestamp` (Unix seconds). */
export function verifySignedWebhook(input: {
  rawBody: string;
  signatureHeader: string | null;
  timestampHeader?: string | null;
  secret: string;
}): { ok: true } | { ok: false; reason: string } {
  const secret = input.secret.trim();
  const sig = String(input.signatureHeader ?? '').trim();
  if (!secret) return { ok: false, reason: 'Webhook secret is not configured.' };
  if (!sig) return { ok: false, reason: 'Missing webhook signature header.' };

  let signedPayload = input.rawBody;
  if (input.timestampHeader !== undefined && input.timestampHeader !== null && input.timestampHeader.trim() !== '') {
    const ts = Number(input.timestampHeader.trim());
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > REPLAY_WINDOW_SEC) {
      return { ok: false, reason: 'Webhook timestamp is outside the 5-minute replay window.' };
    }
    signedPayload = `${ts}.${input.rawBody}`;
  }

  const normalized = sig.startsWith('sha256=') ? sig.slice(7) : sig;
  const expected = createHmac('sha256', secret).update(signedPayload).digest('hex');
  if (!safeEqual(normalized, expected)) {
    return { ok: false, reason: 'Webhook HMAC-SHA256 signature mismatch.' };
  }
  return { ok: true };
}

export async function ingestWebhookEvent(input: {
  source: string;
  rawBody: string;
  signatureHeader: string | null;
  timestampHeader?: string | null;
  secret: string;
  correlationId?: string;
}): Promise<
  | { ok: false; status: 400 | 401; code: string; message: string }
  | { ok: true; duplicate: boolean; id: string; eventId: string; jobId: string }
> {
  const check = verifySignedWebhook({
    rawBody: input.rawBody,
    signatureHeader: input.signatureHeader,
    timestampHeader: input.timestampHeader,
    secret: input.secret
  });
  if (!check.ok) {
    recordWebhookFailure();
    return { ok: false, status: 401, code: 'WEBHOOK_SIGNATURE_INVALID', message: check.reason };
  }

  let parsed: Record<string, unknown>;
  try {
    const obj = JSON.parse(input.rawBody);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Expected JSON object');
    parsed = obj as Record<string, unknown>;
  } catch {
    recordWebhookFailure();
    return { ok: false, status: 400, code: 'INVALID_JSON', message: 'Webhook body must be a valid JSON object.' };
  }

  const payloadHash = createHash('sha256').update(input.rawBody).digest('hex');
  const eventId = String(parsed.eventId ?? parsed.event_id ?? parsed.id ?? `evt_${payloadHash.slice(0, 16)}`).slice(0, 128);
  const eventType = String(parsed.type ?? parsed.event_type ?? parsed.event ?? 'unknown').slice(0, 100);
  const db = await ensureWebhookTable();

  const existing = await db.execute({
    sql: 'SELECT id, job_id FROM telebey_webhook_events WHERE source = ? AND event_id = ?',
    args: [input.source, eventId]
  });
  if (existing.rows[0]) {
    return {
      ok: true,
      duplicate: true,
      id: String(existing.rows[0].id),
      eventId,
      jobId: String(existing.rows[0].job_id ?? '')
    };
  }

  const id = `wh_${randomUUID().slice(0, 12)}`;
  const { jobId } = await enqueueAsyncJob({
    topic: 'provider.callback',
    correlationId: input.correlationId ?? '',
    idempotencyKey: `wh:${input.source}:${eventId}`,
    payload: { webhookRecordId: id, source: input.source, eventId, eventType, data: parsed }
  });

  await db.execute({
    sql: `INSERT INTO telebey_webhook_events
      (id, source, event_id, event_type, correlation_id, payload_hash, payload_json, status, job_id, error, received_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', ?, '', ?)`,
    args: [id, input.source, eventId, eventType, input.correlationId ?? '', payloadHash, input.rawBody.slice(0, 20_000), jobId, new Date().toISOString()]
  });

  return { ok: true, duplicate: false, id, eventId, jobId };
}

export async function webhookEngineSummary() {
  const db = await ensureWebhookTable();
  const totalRes = await db.execute('SELECT status, COUNT(*) AS c FROM telebey_webhook_events GROUP BY status');
  const byStatus: Record<string, number> = {};
  for (const r of totalRes.rows) byStatus[String(r.status)] = Number(r.c);
  const recent = (
    await db.execute('SELECT id, source, event_id, event_type, status, job_id, received_at FROM telebey_webhook_events ORDER BY received_at DESC LIMIT 20')
  ).rows.map((r) => ({
    id: String(r.id),
    source: String(r.source),
    eventId: String(r.event_id),
    eventType: String(r.event_type),
    status: String(r.status),
    jobId: String(r.job_id),
    receivedAt: String(r.received_at)
  }));
  return { byStatus, recent };
}
