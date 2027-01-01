import { randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';

/**
 * Partner Developer Portal Telemetry, Request Logs, Webhook Logs & SDK Catalog (Next Level 05 — Section 6).
 */

let ready: Promise<unknown> | null = null;

async function ensurePortalLogTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_partner_request_logs (
          id TEXT PRIMARY KEY,
          partner_id TEXT NOT NULL,
          method TEXT NOT NULL,
          path TEXT NOT NULL,
          status INTEGER NOT NULL,
          duration_ms REAL NOT NULL,
          created_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_partner_webhook_logs (
          id TEXT PRIMARY KEY,
          partner_id TEXT NOT NULL,
          event_type TEXT NOT NULL,
          target_url TEXT NOT NULL,
          http_status INTEGER NOT NULL,
          delivered INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_partner_req_logs ON telebey_partner_request_logs (partner_id, created_at DESC)'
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

export async function logPartnerApiCall(input: {
  partnerId: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
}) {
  const db = await ensurePortalLogTables();
  await db.execute({
    sql: 'INSERT INTO telebey_partner_request_logs (id, partner_id, method, path, status, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    args: [`plog_${randomUUID().slice(0, 10)}`, input.partnerId, input.method, input.path, input.status, input.durationMs, new Date().toISOString()]
  });
}

export async function getPartnerPortalTelemetry(partnerId: string) {
  const db = await ensurePortalLogTables();
  const [reqRes, whRes] = await Promise.all([
    db.execute({ sql: 'SELECT * FROM telebey_partner_request_logs WHERE partner_id = ? ORDER BY created_at DESC LIMIT 25', args: [partnerId] }),
    db.execute({ sql: 'SELECT * FROM telebey_partner_webhook_logs WHERE partner_id = ? ORDER BY created_at DESC LIMIT 25', args: [partnerId] })
  ]);
  return {
    requestLogs: reqRes.rows.map((r) => ({
      id: String(r.id),
      method: String(r.method),
      path: String(r.path),
      status: Number(r.status),
      durationMs: Number(r.duration_ms),
      createdAt: String(r.created_at)
    })),
    webhookDeliveryLogs: whRes.rows.map((r) => ({
      id: String(r.id),
      eventType: String(r.event_type),
      targetUrl: String(r.target_url),
      httpStatus: Number(r.http_status),
      delivered: Boolean(r.delivered),
      createdAt: String(r.created_at)
    }))
  };
}

export function buildDeveloperPortalSpec(baseUrl: string) {
  return {
    portalVersion: 'v1.5',
    openApiSpecUrl: `${baseUrl}/api/v1/openapi.json`,
    sandbox: {
      enabled: true,
      keyPrefix: 'tbp_test_',
      mockProviderEnv: 'SUPPLIER=mock',
      notice: 'Sandbox keys provision deterministic test ICCIDs without touching real telecom carriers or live customer balances.'
    },
    standards: {
      restBase: `${baseUrl}/api/v1/partner`,
      tmForumOpenApis: [
        { standard: 'TMF620', name: 'Product Catalog Management', endpoint: `${baseUrl}/api/v1/tmf/productCatalogManagement/v4/productOffering` },
        { standard: 'TMF622', name: 'Product Ordering Management', endpoint: `${baseUrl}/api/v1/tmf/productOrderingManagement/v4/productOrder` },
        { standard: 'TMF637', name: 'Product Inventory Management', endpoint: `${baseUrl}/api/v1/tmf/productInventory/v4/product` }
      ]
    },
    rateLimits: {
      defaultMonthlyQuota: 10000,
      idempotencyHeader: 'Idempotency-Key',
      webhookSecurity: 'HTTPS-only + SSRF protection + HMAC-SHA256'
    },
    errorCodes: [
      { code: 'PARTNER_AUTH_REQUIRED', status: 401, meaning: 'Missing X-Partner-Key or Bearer tbp_... header.' },
      { code: 'PARTNER_SCOPE_DENIED', status: 403, meaning: 'Credential lacks required scope for this operation.' },
      { code: 'PARTNER_QUOTA_EXCEEDED', status: 429, meaning: 'Monthly request quota reached; contact B2B account team.' },
      { code: 'IDEMPOTENCY_CONFLICT', status: 409, meaning: 'Idempotency-Key reused with a different payload.' },
      { code: 'INVALID_WEBHOOK_URL', status: 400, meaning: 'Webhook URL blocked by HTTPS/SSRF policy.' }
    ],
    sdkExamples: {
      curl: `curl -H "Authorization: Bearer tbp_test_YOUR_KEY" "${baseUrl}/api/v1/partner/catalog?market=SA"`,
      typescript: `const res = await fetch("${baseUrl}/api/v1/partner/orders", { method: "POST", headers: { Authorization: "Bearer tbp_test_YOUR_KEY", "Idempotency-Key": crypto.randomUUID(), "Content-Type": "application/json" }, body: JSON.stringify({ planId: "uae-10gb", market: "SA", quantity: 1 }) });`,
      python: `import requests\nr = requests.get("${baseUrl}/api/v1/tmf/productCatalogManagement/v4/productOffering?market=SA", headers={"Authorization": "Bearer tbp_test_YOUR_KEY"})`
    }
  };
}
