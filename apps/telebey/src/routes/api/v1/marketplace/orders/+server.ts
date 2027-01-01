import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { authenticateTenantApiKey } from '$lib/server/enterprise/tenantCore';
import {
  authenticateSupplierApiKey,
  isMarketplaceEnabled,
  type CommercialModel
} from '$lib/server/marketplace/exchangeCore';
import {
  confirmMarketplaceOrderSettlement,
  listMarketplaceOrders,
  placeMarketplaceOrder,
  type RoutingPolicy
} from '$lib/server/marketplace/pricingRoutingSettlement';

function readBearer(event: Parameters<RequestHandler>[0]) {
  const auth = event.request.headers.get('authorization') ?? '';
  return auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
}

/** GET /api/v1/marketplace/orders — Lists orders scoped strictly to authenticated Buyer (tbe_), Supplier (tbsup_), or Super Admin. */
export const GET: RequestHandler = async (event) => {
  if (!isMarketplaceEnabled()) return v1Error(event, 503, 'FEATURE_DISABLED', 'Marketplace feature flag is disabled.');
  const token = readBearer(event);
  const [buyerCtx, supCtx] = await Promise.all([authenticateTenantApiKey(token), authenticateSupplierApiKey(token)]);
  const isAdmin = canLocals(event.locals, 'system:config') || canLocals(event.locals, 'billing:read_all');

  if (!buyerCtx && !supCtx && !isAdmin) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires Buyer key (tbe_...), Supplier key (tbsup_...), or Super Admin.');
  }

  const orders = await listMarketplaceOrders(
    buyerCtx ? { buyerId: buyerCtx.tenantId } : supCtx ? { supplierId: supCtx.supplierId } : undefined
  );
  // Buyers never see confidential supplierWholesaleTotalMinor / platformMarginMinor
  const safe = buyerCtx
    ? orders.map(({ supplierWholesaleTotalMinor: _w, platformMarginMinor: _m, ...rest }) => rest)
    : orders;

  return v1Ok(event, { count: safe.length, orders: safe }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/marketplace/orders — Place idempotent bulk wholesale order (pending) OR Super Admin confirm verified settlement. */
export const POST: RequestHandler = async (event) => {
  if (!isMarketplaceEnabled()) return v1Error(event, 503, 'FEATURE_DISABLED', 'Marketplace feature flag is disabled.');
  const token = readBearer(event);
  const buyerCtx = await authenticateTenantApiKey(token);
  const isAdmin = canLocals(event.locals, 'system:config') || canLocals(event.locals, 'finance:approve');

  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'place_order' | 'confirm_settlement';
    orderId?: string;
    buyerId?: string;
    buyerType?: string;
    productId?: string;
    quantity?: number;
    targetCurrency?: string;
    commercialModel?: CommercialModel;
    routingPolicy?: RoutingPolicy;
    idempotencyKey?: string;
  };

  try {
    if (body.action === 'confirm_settlement') {
      if (!isAdmin) return v1Error(event, 403, 'FORBIDDEN', 'Only authorized Finance/Super Admin can confirm payment settlement.');
      if (!body.orderId) return v1Error(event, 400, 'VALIDATION_ERROR', 'orderId is required.');
      const res = await confirmMarketplaceOrderSettlement({
        orderId: body.orderId,
        actor: event.locals.admin?.name || event.locals.admin?.id || 'finance_admin'
      });
      return v1Ok(event, res, 200, { 'cache-control': 'private, no-store' });
    }

    if (!buyerCtx && !isAdmin) return v1Error(event, 403, 'FORBIDDEN', 'Requires Buyer Tenant key (tbe_...) or Super Admin.');
    const idempotencyKey = event.request.headers.get('idempotency-key')?.trim() || body.idempotencyKey?.trim() || '';
    if (!body.productId || !body.quantity || idempotencyKey.length < 6) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'productId, quantity, and Idempotency-Key (>= 6 chars) are required.');
    }

    const res = await placeMarketplaceOrder({
      idempotencyKey,
      buyerId: buyerCtx ? buyerCtx.tenantId : body.buyerId || 'telebey-direct-buyer',
      buyerType: body.buyerType ?? 'enterprise',
      productId: body.productId,
      quantity: body.quantity,
      targetCurrency: body.targetCurrency,
      commercialModel: body.commercialModel,
      routingPolicy: body.routingPolicy
    });
    const orderOut = buyerCtx
      ? (({ supplierWholesaleTotalMinor: _w, platformMarginMinor: _m, ...rest }) => rest)(res.order)
      : res.order;
    return v1Ok(event, { replayed: res.replayed, order: orderOut }, res.replayed ? 200 : 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'MARKETPLACE_ORDER_ERROR', err instanceof Error ? err.message : 'Order failed.');
  }
};
