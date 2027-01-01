import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { getSuperAdminOverview } from '$lib/server/superadmin/businessOverview';
import { recordGovernanceAudit } from '$lib/server/superadmin/governance';

/** GET /api/v1/superadmin/overview — Unified 18-section Super Admin executive dashboard & authorized CSV report export. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'system:audit')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Super Admin or authorized admin role required.');
  }

  const country = event.url.searchParams.get('country');
  const currency = event.url.searchParams.get('currency');
  const provider = event.url.searchParams.get('provider');
  const exportFmt = event.url.searchParams.get('export');

  try {
    const overview = await getSuperAdminOverview({ country, currency, provider });

    if (exportFmt === 'csv') {
      if (!canLocals(event.locals, 'reports:export')) {
        return v1Error(event, 403, 'FORBIDDEN', 'Requires reports:export permission.');
      }
      const actor = event.locals.admin?.name || event.locals.admin?.id || 'admin';
      await recordGovernanceAudit({
        actorIdentity: actor,
        actorType: 'human_admin',
        action: 'report.export.csv',
        affectedResource: 'superadmin:overview',
        newValue: `country=${overview.filters.country},currency=${overview.filters.currency}`,
        result: 'success'
      });
      const csv = [
        'metric,basis,value',
        `total_registered_customers,confirmed,${overview.businessOverview.totalRegisteredCustomers}`,
        `active_subscriptions,confirmed,${overview.businessOverview.activeSubscriptions}`,
        `order_revenue_usd_cents,confirmed,${overview.businessOverview.financials.confirmed.orderRevenueUsdCents}`,
        `processing_orders_usd_cents,pending,${overview.businessOverview.financials.pending.processingOrdersUsdCents}`,
        `gross_margin_usd_cents,estimated,${overview.businessOverview.financials.estimated.grossMarginUsdCents}`,
        `system_health_score,live,${overview.infrastructureAndSecurity.overallHealthScore}`
      ].join('\n');
      return new Response(csv, {
        status: 200,
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="telebey-executive-report.csv"',
          'cache-control': 'private, no-store'
        }
      });
    }

    return v1Ok(event, overview, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'SUPERADMIN_OVERVIEW_ERROR', err instanceof Error ? err.message : 'Failed to load overview.');
  }
};
