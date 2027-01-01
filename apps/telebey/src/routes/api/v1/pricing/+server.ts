import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { calculatePlanPrice, type PricingTier } from '$lib/server/global/pricingEngine';
import { listPlans } from '$lib/server/telebeyStore';

/**
 * GET/POST /api/v1/pricing — Centralized Global Pricing & Tax Calculator.
 * Consumed by Website, iOS, Android, Admin, and Partner API to guarantee consistent prices.
 */
async function handleQuote(
  event: Parameters<RequestHandler>[0],
  params: { planId?: string; market?: string; tier?: PricingTier; quantity?: number; promoCode?: string }
) {
  const plans = (await listPlans()).filter((p) => p.isActive);
  const plan = params.planId ? plans.find((p) => p.id === params.planId || p.code === params.planId) : plans[0];
  if (!plan) return v1Error(event, 404, 'PLAN_NOT_FOUND', 'Requested telecom package was not found.');

  const isAdmin = canLocals(event.locals, 'billing:read_all') || canLocals(event.locals, 'system:config');
  // Prevent retail callers from self-assigning wholesale reseller tiers
  const requestedTier: PricingTier =
    params.tier && (isAdmin || params.tier === 'retail' || params.tier === 'business') ? params.tier : 'retail';

  const quote = await calculatePlanPrice({
    plan,
    marketCode: params.market ?? 'SA',
    tier: requestedTier,
    quantity: params.quantity ?? 1,
    promoCode: params.promoCode ?? null,
    includeWholesale: isAdmin
  });

  return v1Ok(event, { quote }, 200, { 'cache-control': isAdmin ? 'private, no-store' : 'public, max-age=15' });
}

export const GET: RequestHandler = async (event) => {
  return handleQuote(event, {
    planId: event.url.searchParams.get('planId') ?? undefined,
    market: event.url.searchParams.get('market') ?? 'SA',
    tier: (event.url.searchParams.get('tier') as PricingTier | null) ?? 'retail',
    quantity: Number(event.url.searchParams.get('quantity') ?? 1) || 1,
    promoCode: event.url.searchParams.get('promoCode') ?? undefined
  });
};

export const POST: RequestHandler = async (event) => {
  const body = (await event.request.json().catch(() => ({}))) as {
    planId?: string;
    market?: string;
    tier?: PricingTier;
    quantity?: number;
    promoCode?: string;
  };
  return handleQuote(event, body);
};
