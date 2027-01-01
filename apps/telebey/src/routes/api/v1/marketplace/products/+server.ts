import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import type { SupportedCurrency } from '$lib/server/finance/multiCurrency';
import {
  authenticateSupplierApiKey,
  isMarketplaceEnabled,
  listPriceHistory,
  publishMarketplaceProduct,
  searchMarketplaceProducts,
  updateMarketplaceProductPrice,
  type CommercialModel,
  type MarketplaceProduct,
  type ProductCategoryGroup
} from '$lib/server/marketplace/exchangeCore';

function readBearer(event: Parameters<RequestHandler>[0]) {
  const auth = event.request.headers.get('authorization') ?? '';
  return auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
}

/** GET /api/v1/marketplace/products — Buyer/public discovery of verified wholesale offers (confidential wholesale costs hidden from buyers). */
export const GET: RequestHandler = async (event) => {
  if (!isMarketplaceEnabled()) return v1Error(event, 503, 'FEATURE_DISABLED', 'Marketplace feature flag is disabled.');
  const isAdmin = canLocals(event.locals, 'system:config') || canLocals(event.locals, 'providers:read');
  const supCtx = await authenticateSupplierApiKey(readBearer(event));

  const historyFor = event.url.searchParams.get('priceHistoryFor');
  if (historyFor) {
    if (!isAdmin && !supCtx) return v1Error(event, 403, 'FORBIDDEN', 'Price history requires Supplier or Super Admin authorization.');
    const history = await listPriceHistory(historyFor);
    return v1Ok(event, { productId: historyFor, count: history.length, history }, 200, { 'cache-control': 'private, no-store' });
  }

  const country = event.url.searchParams.get('country');
  const categoryGroup = (event.url.searchParams.get('category') || null) as ProductCategoryGroup | null;
  const products = await searchMarketplaceProducts({
    country,
    categoryGroup,
    supplierId: supCtx ? supCtx.supplierId : event.url.searchParams.get('supplierId'),
    includeConfidentialWholesale: isAdmin || Boolean(supCtx)
  });

  return v1Ok(event, { count: products.length, products }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/marketplace/products — Verified Supplier (tbsup_...) or Super Admin publishes products or versions prices. */
export const POST: RequestHandler = async (event) => {
  if (!isMarketplaceEnabled()) return v1Error(event, 503, 'FEATURE_DISABLED', 'Marketplace feature flag is disabled.');
  const isAdmin = canLocals(event.locals, 'system:config') || canLocals(event.locals, 'providers:manage');
  const supCtx = await authenticateSupplierApiKey(readBearer(event));
  if (!isAdmin && !supCtx) return v1Error(event, 403, 'FORBIDDEN', 'Verified Supplier API key (tbsup_...) or Super Admin required.');

  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'publish' | 'update_price';
    supplierId?: string;
    productId?: string;
    categoryGroup?: ProductCategoryGroup;
    subcategory?: string;
    name?: string;
    countryCoverage?: string[];
    networkCoverage?: string[];
    technologies?: string[];
    dataAllowanceMb?: number;
    validityDays?: number;
    speedLimitMbps?: number;
    fairUsagePolicy?: string;
    wholesalePriceMinor?: number;
    newWholesalePriceMinor?: number;
    currency?: SupportedCurrency;
    minOrderQty?: number;
    availableUnits?: number;
    activationMethod?: MarketplaceProduct['activationMethod'];
    commercialModels?: CommercialModel[];
    contractRestrictions?: string;
    reason?: string;
  };

  const supplierId = supCtx ? supCtx.supplierId : body.supplierId;
  if (!supplierId) return v1Error(event, 400, 'VALIDATION_ERROR', 'supplierId is required.');
  if (supCtx && body.supplierId && body.supplierId !== supCtx.supplierId) {
    return v1Error(event, 403, 'CROSS_SUPPLIER_ACCESS_BLOCKED', 'Supplier key cannot act on another supplier.');
  }

  try {
    if (body.action === 'update_price') {
      if (!body.productId || !body.newWholesalePriceMinor) {
        return v1Error(event, 400, 'VALIDATION_ERROR', 'productId and newWholesalePriceMinor are required.');
      }
      const product = await updateMarketplaceProductPrice({
        productId: body.productId,
        supplierId,
        newWholesalePriceMinor: body.newWholesalePriceMinor,
        reason: body.reason,
        actor: supCtx ? `supplier:${supCtx.supplierId}` : event.locals.admin?.name || 'superadmin'
      });
      return v1Ok(event, { product }, 200, { 'cache-control': 'private, no-store' });
    }

    if (!body.categoryGroup || !body.subcategory || !body.name || !body.countryCoverage?.length || !body.wholesalePriceMinor) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'categoryGroup, subcategory, name, countryCoverage, and wholesalePriceMinor are required.');
    }

    const product = await publishMarketplaceProduct({
      supplierId,
      categoryGroup: body.categoryGroup,
      subcategory: body.subcategory,
      name: body.name,
      countryCoverage: body.countryCoverage,
      networkCoverage: body.networkCoverage ?? [],
      technologies: body.technologies ?? ['4G_LTE', '5G_NSA'],
      dataAllowanceMb: body.dataAllowanceMb ?? 5120,
      validityDays: body.validityDays ?? 30,
      speedLimitMbps: body.speedLimitMbps ?? null,
      fairUsagePolicy: body.fairUsagePolicy,
      wholesalePriceMinor: body.wholesalePriceMinor,
      currency: body.currency,
      minOrderQty: body.minOrderQty,
      availableUnits: body.availableUnits,
      activationMethod: body.activationMethod,
      commercialModels: body.commercialModels,
      contractRestrictions: body.contractRestrictions,
      actor: supCtx ? `supplier:${supCtx.supplierId}` : event.locals.admin?.name || 'superadmin'
    });
    return v1Ok(event, { product }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Marketplace product error.';
    const status = msg.includes('SUPPLIER_NOT_VERIFIED') || msg.includes('CROSS_SUPPLIER') ? 403 : 400;
    const code = msg.includes('SUPPLIER_NOT_VERIFIED')
      ? 'SUPPLIER_NOT_VERIFIED'
      : msg.includes('UNVERIFIED_SUPPLIER_COVERAGE')
        ? 'UNVERIFIED_SUPPLIER_COVERAGE'
        : 'MARKETPLACE_PRODUCT_ERROR';
    return v1Error(event, status, code, msg);
  }
};
