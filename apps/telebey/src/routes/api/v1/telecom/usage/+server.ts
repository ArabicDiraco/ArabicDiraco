import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { getSubscriptionUsageBalance, ingestUsageEvent, listUsageEvents } from '$lib/server/telecom/usageEngine';

/** GET /api/v1/telecom/usage — Deduplicated real-time usage events & remaining balance. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'customers:read_all')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Telecom operator or admin permission required.');
  }
  const subscriptionId = event.url.searchParams.get('subscriptionId');
  const [events, balance] = await Promise.all([
    listUsageEvents({ subscriptionId, limit: 100 }),
    subscriptionId ? getSubscriptionUsageBalance(subscriptionId) : Promise.resolve(null)
  ]);
  return v1Ok(event, { count: events.length, balance, events }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/telecom/usage — Ingest deduplicated usage/CDR event (never double-charges duplicate eventId). */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'telecom:provision') && !canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires telecom:provision or system:config permission.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    source?: string;
    eventId?: string;
    subscriptionId?: string;
    iccid?: string;
    sessionId?: string;
    dataMb?: number;
    voiceSec?: number;
    smsCount?: number;
    isRoaming?: boolean;
    countryCode?: string;
    networkName?: string;
    allowanceMb?: number;
    measuredAt?: string;
  };
  if (!body.source || !body.eventId || !body.subscriptionId) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'source, eventId, and subscriptionId are required.');
  }

  const result = await ingestUsageEvent({
    source: body.source,
    eventId: body.eventId,
    subscriptionId: body.subscriptionId,
    iccid: body.iccid,
    sessionId: body.sessionId,
    dataMb: body.dataMb,
    voiceSec: body.voiceSec,
    smsCount: body.smsCount,
    isRoaming: body.isRoaming,
    countryCode: body.countryCode,
    networkName: body.networkName,
    allowanceMb: body.allowanceMb,
    measuredAt: body.measuredAt
  });

  return v1Ok(event, result, result.deduplicated ? 200 : 201, { 'cache-control': 'private, no-store' });
};
