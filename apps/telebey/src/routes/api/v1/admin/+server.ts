import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { asyncQueueSummary } from '$lib/server/core/jobQueue';
import { canLocals, rbacMatrixSummary, roleOfLocals } from '$lib/server/core/rbac';
import { allCircuitStatuses } from '$lib/server/core/resilience';
import { webhookEngineSummary } from '$lib/server/core/webhookEngine';
import { providersOverview } from '$lib/server/providers/engine';
import { telemetrySnapshot } from '$lib/server/telemetry';
import { getPlatformStats, listAuditLogs } from '$lib/server/telebeyStore';

/** /api/v1/admin — RBAC-protected operations summary (real verified database & runtime telemetry only). */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:audit') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Administrator role required.');
  }

  const [platformStats, queue, webhooks, auditLogs] = await Promise.all([
    getPlatformStats(),
    asyncQueueSummary(),
    webhookEngineSummary(),
    listAuditLogs(25)
  ]);

  return v1Ok(
    event,
    {
      role: roleOfLocals(event.locals),
      rbacMatrix: rbacMatrixSummary(),
      platformStats,
      providers: providersOverview(),
      circuitBreakers: allCircuitStatuses(),
      asyncQueue: queue,
      webhooks,
      telemetry: telemetrySnapshot(),
      recentAuditLogs: auditLogs
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};
