import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { authenticateTenantApiKey } from '$lib/server/enterprise/tenantCore';
import { authenticateSupplierApiKey, isMarketplaceEnabled } from '$lib/server/marketplace/exchangeCore';
import { getMarketplaceAnalytics } from '$lib/server/marketplace/pricingRoutingSettlement';

/** GET /api/v1/marketplace/analytics — Global Super Admin, Buyer, or Supplier exchange metrics (separates settled vs pending). */
export const GET: RequestHandler = async (event) => {
  if (!isMarketplaceEnabled()) return v1Error(event, 503, 'FEATURE_DISABLED', 'Marketplace feature flag is disabled.');
  const auth = event.request.headers.get('authorization') ?? '';
  const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  const [buyerCtx, supCtx] = await Promise.all([authenticateTenantApiKey(token), authenticateSupplierApiKey(token)]);
  const isAdmin = canLocals(event.locals, 'system:metrics') || canLocals(event.locals, 'system:config');

  if (!buyerCtx && !supCtx && !isAdmin) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires Buyer key, Supplier key, or Super Admin.');
  }

  const data = await getMarketplaceAnalytics(
    buyerCtx ? { buyerId: buyerCtx.tenantId } : supCtx ? { supplierId: supCtx.supplierId } : undefined
  );
  return v1Ok(event, data, 200, { 'cache-control': 'private, no-store' });
};
