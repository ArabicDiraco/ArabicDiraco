import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { runAiFinancialIntelligence } from '$lib/server/finance/invoicingAndRecon';

/** POST /api/v1/finance/ai-intel — Read-only AI Financial Intelligence (never transfers, refunds, or edits balances). */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'billing:read_all') && !canLocals(event.locals, 'finance:approve')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Finance or Admin role required.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    topic?: 'payment_failures' | 'financial_anomalies' | 'revenue_and_margins' | 'reseller_performance' | 'gateway_coverage';
  };
  const report = await runAiFinancialIntelligence({
    topic: body.topic ?? 'financial_anomalies',
    actor: event.locals.admin?.name || event.locals.admin?.id || 'finance'
  });
  return v1Ok(event, report, 200, { 'cache-control': 'private, no-store' });
};
