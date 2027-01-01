import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { resolveEnterpriseCaller } from '$lib/server/enterprise/routeAuth';
import {
  createTenantProduct,
  listTenantProducts,
  type TenantProductRecord
} from '$lib/server/enterprise/whiteLabelCatalogAndBilling';

/** GET /api/v1/enterprise/products — List strictly tenant-isolated white-label telecom products. */
export const GET: RequestHandler = async (event) => {
  const { caller, error } = await resolveEnterpriseCaller(event, event.url.searchParams.get('tenantId'));
  if (error || !caller) return error!;
  const products = await listTenantProducts(caller.tenantId);
  return v1Ok(event, { tenantId: caller.tenantId, count: products.length, products }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/enterprise/products — Create white-label product mapped to an active Telebey plan with wholesale floor guard. */
export const POST: RequestHandler = async (event) => {
  const body = (await event.request.json().catch(() => ({}))) as {
    tenantId?: string;
    basePlanId?: string;
    productType?: TenantProductRecord['productType'];
    brandProductName?: string;
    brandDescription?: string;
    retailPriceMinor?: number;
    resellerMarginPct?: number;
  };
  const { caller, error } = await resolveEnterpriseCaller(event, body.tenantId);
  if (error || !caller) return error!;

  if (!body.basePlanId || !body.brandProductName || !body.retailPriceMinor) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'basePlanId, brandProductName, and retailPriceMinor are required.');
  }

  try {
    const product = await createTenantProduct({
      tenantId: caller.tenantId,
      basePlanId: body.basePlanId,
      productType: body.productType,
      brandProductName: body.brandProductName,
      brandDescription: body.brandDescription,
      retailPriceMinor: body.retailPriceMinor,
      resellerMarginPct: body.resellerMarginPct,
      actor: caller.actor
    });
    return v1Ok(event, { product }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Product creation failed.';
    return v1Error(event, 400, msg.includes('BELOW_WHOLESALE_PRICE') ? 'BELOW_WHOLESALE_PRICE' : 'PRODUCT_ERROR', msg);
  }
};
