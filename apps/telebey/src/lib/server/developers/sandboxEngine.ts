import { randomBytes, randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';

/**
 * Isolated Developer Sandbox Engine (Next Level 09 — Sections 5 & 10).
 *
 * Strictly isolated in `telebey_sandbox_records`:
 * - Zero access to real customer records, real carrier APIs, or real financial accounts.
 * - Explicitly blocks production credentials (`environment === 'production'`) from calling sandbox simulators.
 */

export type SandboxAction =
  | 'create_test_customer'
  | 'provision_simulated_esim'
  | 'activate_simulated_sim'
  | 'mock_payment'
  | 'simulate_webhook'
  | 'simulate_error';

let ready: Promise<unknown> | null = null;

async function ensureSandboxTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_sandbox_records (
          id TEXT PRIMARY KEY,
          app_id TEXT NOT NULL,
          kind TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_sandbox_app ON telebey_sandbox_records (app_id, created_at DESC)'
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

export async function runSandboxSimulation(input: {
  appId: string;
  environment: string;
  action: SandboxAction;
  params?: Record<string, unknown>;
}) {
  if (input.environment === 'production') {
    throw new Error('SANDBOX_ONLY_PRODUCTION_BLOCKED: Production credentials cannot invoke sandbox simulators.');
  }

  const db = await ensureSandboxTable();
  const id = `sbx_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const params = input.params ?? {};

  let result: Record<string, unknown>;

  switch (input.action) {
    case 'create_test_customer':
      result = {
        sandbox: true,
        customerId: `sbx_cust_${randomBytes(4).toString('hex')}`,
        email: String(params.email ?? `sandbox.${id}@telebey.test`),
        market: String(params.market ?? 'SA'),
        status: 'verified_sandbox'
      };
      break;

    case 'provision_simulated_esim': {
      const suffix = randomBytes(6).toString('hex').replace(/[a-f]/g, '5').slice(0, 12);
      const iccid = `8999900${suffix}`;
      result = {
        sandbox: true,
        iccid,
        eid: '89049032005008882600000000000001',
        lpaActivationCode: `LPA:1$sandbox.smdp.telebey.test$SBX_${id.toUpperCase()}`,
        provider: 'mock_sandbox_carrier',
        market: String(params.market ?? 'SA'),
        state: 'released'
      };
      break;
    }

    case 'activate_simulated_sim':
      result = {
        sandbox: true,
        iccid: String(params.iccid ?? '8999900111222333444'),
        status: 'active',
        network: 'Telebey Sandbox 5G',
        activatedAt: now
      };
      break;

    case 'mock_payment': {
      const outcome = String(params.outcome ?? 'succeeded');
      result = {
        sandbox: true,
        paymentId: `sbx_pi_${randomBytes(6).toString('hex')}`,
        gateway: String(params.gateway ?? 'moyasar_sandbox'),
        currency: String(params.currency ?? 'SAR'),
        amountMinor: Number(params.amountMinor ?? 5000),
        outcome: ['succeeded', 'declined', 'requires_3ds'].includes(outcome) ? outcome : 'succeeded',
        realMoneyMoved: false
      };
      break;
    }

    case 'simulate_webhook':
      result = {
        sandbox: true,
        eventId: `sbx_evt_${randomBytes(6).toString('hex')}`,
        eventType: String(params.eventType ?? 'esim.provisioned'),
        signedHeaderExample: `sha256=${randomBytes(32).toString('hex')}`,
        delivered: true
      };
      break;

    case 'simulate_error': {
      const statusCode = Number(params.statusCode ?? 429);
      return {
        simulatedError: true,
        statusCode: [400, 401, 403, 409, 429, 503].includes(statusCode) ? statusCode : 429,
        code: `SANDBOX_SIMULATED_${statusCode}`,
        message: `Deterministic sandbox error simulation (HTTP ${statusCode}).`
      };
    }
  }

  await db.execute({
    sql: 'INSERT INTO telebey_sandbox_records (id, app_id, kind, payload_json, created_at) VALUES (?, ?, ?, ?, ?)',
    args: [id, input.appId, input.action, JSON.stringify(result), now]
  });

  return { id, action: input.action, isolatedFromProduction: true, createdAt: now, data: result };
}

export async function listSandboxRecords(appId: string, limit = 30) {
  const db = await ensureSandboxTable();
  const res = await db.execute({
    sql: 'SELECT * FROM telebey_sandbox_records WHERE app_id = ? ORDER BY created_at DESC LIMIT ?',
    args: [appId, Math.min(limit, 100)]
  });
  return res.rows.map((r) => ({
    id: String(r.id),
    kind: String(r.kind),
    payload: JSON.parse(String(r.payload_json ?? '{}')) as Record<string, unknown>,
    createdAt: String(r.created_at)
  }));
}
