import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { recordDevApiMetric } from '$lib/server/developers/devAnalyticsAndAi';
import { authenticateDevBearer } from '$lib/server/developers/devApps';
import { listSandboxRecords, runSandboxSimulation, type SandboxAction } from '$lib/server/developers/sandboxEngine';

/** GET /api/v1/developers/sandbox — List isolated sandbox simulation records for this sandbox application. */
export const GET: RequestHandler = async (event) => {
  const started = performance.now();
  const auth = await authenticateDevBearer(event, 'sandbox:execute');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);
  if (auth.environment === 'production') {
    return v1Error(event, 403, 'SANDBOX_ONLY_PRODUCTION_BLOCKED', 'Production tokens cannot access the isolated sandbox.');
  }
  const records = await listSandboxRecords(auth.app.id, 30);
  void recordDevApiMetric({ appId: auth.app.id, endpoint: '/developers/sandbox', method: 'GET', status: 200, latencyMs: performance.now() - started });
  return v1Ok(event, { appId: auth.app.id, environment: auth.environment, isolatedFromProduction: true, count: records.length, records }, 200, {
    'cache-control': 'private, no-store'
  });
};

/** POST /api/v1/developers/sandbox — Execute isolated sandbox simulations (eSIM, SIM, mock payment, webhook, error simulation). */
export const POST: RequestHandler = async (event) => {
  const started = performance.now();
  const auth = await authenticateDevBearer(event, 'sandbox:execute');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  const body = (await event.request.json().catch(() => ({}))) as {
    action?: SandboxAction;
    params?: Record<string, unknown>;
  };
  if (!body.action) return v1Error(event, 400, 'VALIDATION_ERROR', 'action is required.');

  try {
    const res = await runSandboxSimulation({
      appId: auth.app.id,
      environment: auth.environment,
      action: body.action,
      params: body.params
    });

    if ('simulatedError' in res && res.simulatedError) {
      void recordDevApiMetric({ appId: auth.app.id, endpoint: '/developers/sandbox', method: 'POST', status: res.statusCode, latencyMs: performance.now() - started });
      return v1Error(event, res.statusCode, res.code, res.message);
    }

    void recordDevApiMetric({ appId: auth.app.id, endpoint: '/developers/sandbox', method: 'POST', status: 201, latencyMs: performance.now() - started });
    return v1Ok(event, res, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Sandbox simulation failed.';
    const status = msg.includes('SANDBOX_ONLY_PRODUCTION_BLOCKED') ? 403 : 400;
    void recordDevApiMetric({ appId: auth.app.id, endpoint: '/developers/sandbox', method: 'POST', status, latencyMs: performance.now() - started });
    return v1Error(event, status, status === 403 ? 'SANDBOX_ONLY_PRODUCTION_BLOCKED' : 'SANDBOX_ERROR', msg);
  }
};
