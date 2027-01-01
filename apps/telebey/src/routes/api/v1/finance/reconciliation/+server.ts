import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { runFinancialReconciliation } from '$lib/server/finance/invoicingAndRecon';

/** GET /api/v1/finance/reconciliation — Automated settlement & ledger reconciliation (zero auto-adjustment). */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'billing:read_all') && !canLocals(event.locals, 'system:audit')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Finance or Audit role required.');
  }
  const report = await runFinancialReconciliation();
  return v1Ok(event, report, 200, { 'cache-control': 'private, no-store' });
};
