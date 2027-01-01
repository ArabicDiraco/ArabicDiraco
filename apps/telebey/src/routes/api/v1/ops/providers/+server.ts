import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { evaluateProviderFailover, providerResilienceSnapshot } from '$lib/server/ops/providerResilience';

/** GET /api/v1/ops/providers — Independent per-provider health scores, latency, circuits & queue status. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'providers:read') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires providers:read or system:metrics permission.');
  }
  const probe = event.url.searchParams.get('probe') === '1';
  const snap = await providerResilienceSnapshot(probe);
  return v1Ok(event, snap, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/ops/providers — Evaluates failover compatibility & active-transaction safety guard. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'providers:manage') && !canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires providers:manage or system:config permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    fromProvider?: string;
    toProvider?: string;
    hasActiveCustomerTransaction?: boolean;
    capabilitiesCompatible?: boolean;
    transactionState?: 'idle' | 'pending_payment' | 'provisioning_in_flight' | 'completed';
  };
  if (!body.fromProvider || !body.toProvider) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'fromProvider and toProvider are required.');
  }

  const evaluation = evaluateProviderFailover({
    fromProvider: body.fromProvider,
    toProvider: body.toProvider,
    hasActiveCustomerTransaction: Boolean(body.hasActiveCustomerTransaction),
    capabilitiesCompatible: Boolean(body.capabilitiesCompatible),
    transactionState: body.transactionState ?? 'idle'
  });

  return v1Ok(event, evaluation, 200, { 'cache-control': 'private, no-store' });
};
