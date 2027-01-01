import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { listUsageCharges, rateAndBillSubscriptionUsage } from '$lib/server/finance/usageBilling';

/** GET /api/v1/finance/usage-billing — Traceable telecom usage billing charges linked to source usage events. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'billing:read_all') && !canLocals(event.locals, 'finance:approve')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Finance or Admin role required.');
  }
  const subscriptionId = event.url.searchParams.get('subscriptionId');
  const charges = await listUsageCharges(subscriptionId);
  return v1Ok(event, { count: charges.length, charges }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/finance/usage-billing — Rate & bill unbilled authoritative usage events (zero duplicate charges). */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'finance:approve') && !canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires finance:approve permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as { subscriptionId?: string; currency?: string };
  if (!body.subscriptionId) return v1Error(event, 400, 'VALIDATION_ERROR', 'subscriptionId is required.');

  try {
    const result = await rateAndBillSubscriptionUsage({
      subscriptionId: body.subscriptionId,
      currency: body.currency ?? 'SAR',
      actor: event.locals.admin?.name || event.locals.admin?.id || 'finance'
    });
    return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'USAGE_BILLING_ERROR', err instanceof Error ? err.message : 'Usage billing failed.');
  }
};
