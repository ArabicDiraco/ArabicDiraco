import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { cgratesAdapterStatus, rateEventWithCgratesOrNative } from '$lib/server/b2b/cgratesAdapter';
import {
  calculateHierarchyCommissions,
  listB2bLedger,
  recordB2bLedgerEntry,
  type B2bLedgerEntry
} from '$lib/server/b2b/resellerHierarchy';
import { canLocals } from '$lib/server/core/rbac';
import { listPlans } from '$lib/server/telebeyStore';

/** GET /api/v1/b2b/resellers — Reseller ledger history & CGRateS external rating adapter status. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'billing:read_all') && !canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Finance or Admin role required.');
  }
  const orgId = event.url.searchParams.get('orgId');
  const ledger = orgId ? await listB2bLedger(orgId) : [];
  return v1Ok(
    event,
    {
      orgId: orgId ?? null,
      ledgerCount: ledger.length,
      ledger,
      ratingAdapter: cgratesAdapterStatus()
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};

/** POST /api/v1/b2b/resellers — Calculate 4-level hierarchy commissions, record authorized ledger entries, or test CGRateS rating. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'finance:approve') && !canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires finance:approve or system:config permission.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'ledger' | 'commission_preview' | 'rate_event';
    orgId?: string;
    kind?: B2bLedgerEntry['kind'];
    amountMinor?: number;
    referenceId?: string;
    note?: string;
    orderTotalMinor?: number;
    planId?: string;
    market?: string;
  };

  const actor = event.locals.admin?.name || event.locals.admin?.id || 'admin';

  try {
    if (body.action === 'commission_preview') {
      if (!body.orgId || !body.orderTotalMinor) {
        return v1Error(event, 400, 'VALIDATION_ERROR', 'orgId and orderTotalMinor are required.');
      }
      const preview = await calculateHierarchyCommissions(body.orgId, body.orderTotalMinor);
      return v1Ok(event, preview, 200, { 'cache-control': 'private, no-store' });
    }

    if (body.action === 'rate_event') {
      const plans = (await listPlans()).filter((p) => p.isActive);
      const plan = body.planId ? plans.find((p) => p.id === body.planId) : plans[0];
      if (!plan) return v1Error(event, 404, 'PLAN_NOT_FOUND', 'No active plan available for rating.');
      const rated = await rateEventWithCgratesOrNative({
        tenant: body.orgId || 'telebey.com',
        account: body.orgId || 'default',
        destinationMarket: body.market || 'SA',
        plan
      });
      return v1Ok(event, rated, 200, { 'cache-control': 'private, no-store' });
    }

    if (!body.orgId || !body.kind || !body.amountMinor) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'orgId, kind, and amountMinor are required for ledger entries.');
    }

    const entry = await recordB2bLedgerEntry({
      orgId: body.orgId,
      kind: body.kind,
      amountMinor: body.amountMinor,
      referenceId: body.referenceId,
      note: body.note,
      actor
    });
    return v1Ok(event, { entry }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'RESELLER_LEDGER_ERROR', err instanceof Error ? err.message : 'Reseller operation failed.');
  }
};
