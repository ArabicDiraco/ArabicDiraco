import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { assertSafeOutboundUrl } from '../ssrf';
import { getDb } from '../telebeyStore';
import { seal, unseal } from '../vault';

/**
 * Developer Webhook Management Engine (Next Level 09 — Section 8).
 * Supports all 11 lifecycle event categories, HTTPS-only SSRF validation, encrypted signing secret,
 * secret rotation, delivery & retry logs, HMAC-SHA256 replay-protected signatures, and safe manual replay.
 */

export const DEV_WEBHOOK_EVENTS = [
  'customer.created',
  'subscription.created',
  'subscription.activated',
  'subscription.suspended',
  'sim.activated',
  'esim.provisioned',
  'usage.updated',
  'payment.completed',
  'payment.failed',
  'invoice.created',
  'refund.completed'
] as const;
export type DevWebhookEventType = (typeof DEV_WEBHOOK_EVENTS)[number];

export interface DevWebhookEndpoint {
  id: string;
  appId: string;
  url: string;
  events: DevWebhookEventType[];
  secretPrefix: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

let ready: Promise<unknown> | null = null;

async function ensureDevWebhookTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_dev_webhooks (
          id TEXT PRIMARY KEY,
          app_id TEXT NOT NULL,
          url TEXT NOT NULL,
          events_json TEXT NOT NULL,
          secret_prefix TEXT NOT NULL,
          secret_sealed TEXT NOT NULL,
          enabled INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_dev_webhook_deliveries (
          id TEXT PRIMARY KEY,
          webhook_id TEXT NOT NULL,
          app_id TEXT NOT NULL,
          event_id TEXT NOT NULL,
          event_type TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          signature_header TEXT NOT NULL,
          timestamp_sec INTEGER NOT NULL,
          http_status INTEGER NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 1,
          status TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_dev_wh_app ON telebey_dev_webhooks (app_id)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_dev_wh_del ON telebey_dev_webhook_deliveries (app_id, created_at DESC)'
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

function mapHook(r: Record<string, unknown>): DevWebhookEndpoint {
  return {
    id: String(r.id),
    appId: String(r.app_id),
    url: String(r.url),
    events: JSON.parse(String(r.events_json ?? '[]')) as DevWebhookEventType[],
    secretPrefix: String(r.secret_prefix),
    enabled: Boolean(r.enabled),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

export async function registerDevWebhook(input: { appId: string; url: string; events: string[] }) {
  const safeUrl = assertSafeOutboundUrl(input.url, { allowHttp: false }).toString();
  const allowed = new Set<string>(DEV_WEBHOOK_EVENTS);
  const events = input.events.filter((e) => allowed.has(e)) as DevWebhookEventType[];
  if (events.length === 0) throw new Error(`Select at least one valid event (${DEV_WEBHOOK_EVENTS.join(', ')}).`);

  const db = await ensureDevWebhookTables();
  const id = `dwh_${randomUUID().slice(0, 10)}`;
  const signingSecret = `whsec_tb_${randomBytes(24).toString('base64url')}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_dev_webhooks (id, app_id, url, events_json, secret_prefix, secret_sealed, enabled, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    args: [id, input.appId, safeUrl, JSON.stringify(events), signingSecret.slice(0, 14), seal('dev webhook secret', signingSecret, id), now, now]
  });

  return {
    webhook: { id, appId: input.appId, url: safeUrl, events, secretPrefix: signingSecret.slice(0, 14), enabled: true, createdAt: now, updatedAt: now },
    signingSecret
  };
}

export async function rotateDevWebhookSecret(webhookId: string, appId: string) {
  const db = await ensureDevWebhookTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_dev_webhooks WHERE id = ? AND app_id = ?', args: [webhookId, appId] });
  if (!res.rows[0]) throw new Error('Webhook endpoint not found for this application.');
  const signingSecret = `whsec_tb_${randomBytes(24).toString('base64url')}`;
  const now = new Date().toISOString();
  await db.execute({
    sql: 'UPDATE telebey_dev_webhooks SET secret_prefix = ?, secret_sealed = ?, updated_at = ? WHERE id = ?',
    args: [signingSecret.slice(0, 14), seal('dev webhook secret', signingSecret, webhookId), now, webhookId]
  });
  return { webhookId, secretPrefix: signingSecret.slice(0, 14), signingSecret, rotatedAt: now };
}

/** Signs a test/replay delivery using HMAC-SHA256(timestamp.payload) and logs the delivery record. */
export async function recordSignedWebhookDelivery(input: {
  webhookId: string;
  appId: string;
  eventType: DevWebhookEventType;
  payload: Record<string, unknown>;
  isReplay?: boolean;
}) {
  const db = await ensureDevWebhookTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_dev_webhooks WHERE id = ? AND app_id = ?', args: [input.webhookId, input.appId] });
  if (!res.rows[0]) throw new Error('Webhook endpoint not found for this application.');

  const secret = unseal('dev webhook secret', String(res.rows[0].secret_sealed), input.webhookId);
  const ts = Math.floor(Date.now() / 1000);
  const eventId = `evt_${randomUUID().slice(0, 12)}`;
  const rawPayload = JSON.stringify({ eventId, eventType: input.eventType, replay: Boolean(input.isReplay), data: input.payload });
  const sig = `sha256=${createHmac('sha256', secret).update(`${ts}.${rawPayload}`).digest('hex')}`;
  const delId = `del_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_dev_webhook_deliveries
      (id, webhook_id, app_id, event_id, event_type, payload_json, signature_header, timestamp_sec, http_status, attempts, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 200, 1, 'delivered_simulated', ?)`,
    args: [delId, input.webhookId, input.appId, eventId, input.eventType, rawPayload, sig, ts, now]
  });

  return { deliveryId: delId, webhookId: input.webhookId, eventId, eventType: input.eventType, timestampSec: ts, signatureHeader: sig, status: 'delivered_simulated', createdAt: now };
}

export async function listDevWebhooksAndDeliveries(appId: string) {
  const db = await ensureDevWebhookTables();
  const [hooksRes, delRes] = await Promise.all([
    db.execute({ sql: 'SELECT * FROM telebey_dev_webhooks WHERE app_id = ? ORDER BY created_at DESC', args: [appId] }),
    db.execute({ sql: 'SELECT * FROM telebey_dev_webhook_deliveries WHERE app_id = ? ORDER BY created_at DESC LIMIT 30', args: [appId] })
  ]);
  return {
    availableEvents: DEV_WEBHOOK_EVENTS,
    webhooks: hooksRes.rows.map((r) => mapHook(r as Record<string, unknown>)),
    deliveries: delRes.rows.map((r) => ({
      id: String(r.id),
      webhookId: String(r.webhook_id),
      eventId: String(r.event_id),
      eventType: String(r.event_type),
      timestampSec: Number(r.timestamp_sec),
      httpStatus: Number(r.http_status),
      attempts: Number(r.attempts),
      status: String(r.status),
      createdAt: String(r.created_at)
    }))
  };
}
