import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { analyzeOperationalTelemetry, type AiOpsTelemetryInput } from '$lib/server/ops/aiOps';
import { telemetrySnapshot } from '$lib/server/telemetry';

/**
 * POST /api/v1/ops/ai-analyze — AI Infrastructure Operations Assistant.
 * Scrubs any accidental secret patterns before analyzing logs/metrics and outputs permission-tagged recommendations.
 */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'system:audit')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:metrics or system:audit permission.');
  }

  const body = (await event.request.json().catch(() => ({}))) as AiOpsTelemetryInput;
  const live = telemetrySnapshot();

  const report = analyzeOperationalTelemetry({
    errorLogs: body.errorLogs ?? [],
    http5xxCount: body.http5xxCount ?? live.httpErrors5xx,
    httpRequestsTotal: body.httpRequestsTotal ?? live.httpRequestsTotal,
    httpAvgLatencyMs: body.httpAvgLatencyMs ?? live.httpAvgDurationMs,
    authFailures: body.authFailures ?? live.authFailures,
    providerErrors: body.providerErrors ?? live.providerErrors,
    webhookFailures: body.webhookFailures ?? live.webhookFailures,
    paymentFailures: body.paymentFailures ?? live.paymentFailures,
    deadLetterJobs: body.deadLetterJobs ?? 0,
    diskUsedPct: body.diskUsedPct ?? 0,
    memoryUsedPct: body.memoryUsedPct ?? 0,
    cpuLoadPct: body.cpuLoadPct ?? 0,
    openCircuits: body.openCircuits ?? []
  });

  return v1Ok(event, report, 200, { 'cache-control': 'private, no-store' });
};
