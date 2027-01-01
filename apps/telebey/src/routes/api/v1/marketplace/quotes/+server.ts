import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { isMarketplaceEnabled, type CommercialModel } from '$lib/server/marketplace/exchangeCore';
import { quoteMarketplaceOrder } from '$lib/server/marketplace/pricingRoutingSettlement';

/** POST /api/v1/marketplace/quotes — Wholesale pricing & volume quotation engine with negative-margin protection. */
export const POST: RequestHandler = async (event) => {
  if (!isMarketplaceEnabled()) return v1Error(event, 503, 'FEATURE_DISABLED', 'Marketplace feature flag is disabled.');
  const isAdmin = canLocals(event.locals, 'system:config') || canLocals(event.locals, 'billing:read_all');

  const body = (await event.request.json().catch(() => ({}))) as {
    productId?: string;
    quantity?: number;
    targetCurrency?: string;
    platformMarginPct?: number;
    buyerResellerMarkupPct?: number;
    commercialModel?: CommercialModel;
    allowNegativeMarginOverride?: boolean;
  };
  if (!body.productId || !body.quantity) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'productId and quantity are required.');
  }

  try {
    const quote = await quoteMarketplaceOrder({
      productId: body.productId,
      quantity: body.quantity,
      targetCurrency: body.targetCurrency,
      platformMarginPct: body.platformMarginPct,
      buyerResellerMarkupPct: body.buyerResellerMarkupPct,
      commercialModel: body.commercialModel,
      allowNegativeMarginOverride: isAdmin && Boolean(body.allowNegativeMarginOverride),
      includeConfidentialWholesale: isAdmin
    });
    const { _internal: _drop, ...publicQuote } = quote;
    return v1Ok(event, { quote: publicQuote }, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Quotation error.';
    const code = msg.includes('NEGATIVE_MARGIN_BLOCKED')
      ? 'NEGATIVE_MARGIN_BLOCKED'
      : msg.includes('BELOW_MOQ')
        ? 'BELOW_MOQ'
        : 'QUOTE_ERROR';
    return v1Error(event, 400, code, msg);
  }
};
