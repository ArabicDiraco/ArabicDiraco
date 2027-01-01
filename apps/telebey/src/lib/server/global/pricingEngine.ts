import type { ApiPlan } from '../telebeyStore';
import { getMarket, type MarketConfig } from './markets';

/**
 * Centralized Global Pricing & Tax Calculation Service (Next Level 04 — Section 7).
 * Single source of truth consumed by Website, iOS, Android, Admin Dashboard, and Partner API.
 * Prevents pricing drift across channels while preserving existing USD base prices on ApiPlan.
 */

export type PricingTier = 'retail' | 'business' | 'reseller_bronze' | 'reseller_silver' | 'reseller_gold';

const TIER_DISCOUNT_PCT: Record<PricingTier, number> = {
  retail: 0,
  business: 8,
  reseller_bronze: 10,
  reseller_silver: 18,
  reseller_gold: 25
};

const PROMO_CODES: Record<string, { discountPct: number; label: string }> = {
  LAUNCH10: { discountPct: 10, label: 'Launch Welcome 10%' },
  GCC15: { discountPct: 15, label: 'GCC Expansion 15%' },
  KSA2026: { discountPct: 12, label: 'Saudi Launch 12%' }
};

export interface PricingQuote {
  planId: string;
  planCode: string;
  planName: string;
  market: string;
  currency: MarketConfig['currency'];
  fxRateFromUsd: number;
  tier: PricingTier;
  quantity: number;
  baseRetailUsdCents: number;
  unitRetailLocalMinor: number;
  unitTierLocalMinor: number;
  subtotalLocalMinor: number;
  promoCode: string | null;
  promoDiscountLocalMinor: number;
  taxableLocalMinor: number;
  vatRatePct: number;
  taxLocalMinor: number;
  totalLocalMinor: number;
  formattedTotal: string;
  /** Only exposed to Admin or authorized wholesale callers — never shown on public retail responses. */
  wholesale?: {
    estimatedWholesaleUsdCents: number;
    estimatedWholesaleLocalMinor: number;
    grossMarginPct: number;
  };
}

function formatMoney(minorUnits: number, currency: MarketConfig['currency']): string {
  const major = (minorUnits / 100).toFixed(2);
  return `${currency} ${major}`;
}

export async function calculatePlanPrice(input: {
  plan: Pick<ApiPlan, 'id' | 'code' | 'name' | 'priceCents'>;
  marketCode?: string | null;
  tier?: PricingTier;
  quantity?: number;
  promoCode?: string | null;
  includeWholesale?: boolean;
}): Promise<PricingQuote> {
  const market = await getMarket(input.marketCode);
  const tier: PricingTier = input.tier && input.tier in TIER_DISCOUNT_PCT ? input.tier : 'retail';
  const quantity = Math.min(Math.max(Math.floor(input.quantity ?? 1), 1), 500);

  const unitRetailLocalMinor = Math.round(input.plan.priceCents * market.fxRateFromUsd);
  const tierDiscountPct = TIER_DISCOUNT_PCT[tier];
  const unitTierLocalMinor = Math.round(unitRetailLocalMinor * (1 - tierDiscountPct / 100));
  const subtotalLocalMinor = unitTierLocalMinor * quantity;

  const cleanPromo = String(input.promoCode ?? '').trim().toUpperCase();
  const promo = cleanPromo && cleanPromo in PROMO_CODES ? PROMO_CODES[cleanPromo] : null;
  // Promotional codes apply only to retail/business orders (never stacked on wholesale reseller tiers)
  const promoDiscountLocalMinor =
    promo && (tier === 'retail' || tier === 'business') ? Math.round(subtotalLocalMinor * (promo.discountPct / 100)) : 0;

  const taxableLocalMinor = Math.max(0, subtotalLocalMinor - promoDiscountLocalMinor);
  const taxLocalMinor = Math.round(taxableLocalMinor * (market.vatRatePct / 100));
  const totalLocalMinor = taxableLocalMinor + taxLocalMinor;

  const quote: PricingQuote = {
    planId: input.plan.id,
    planCode: input.plan.code,
    planName: input.plan.name,
    market: market.countryCode,
    currency: market.currency,
    fxRateFromUsd: market.fxRateFromUsd,
    tier,
    quantity,
    baseRetailUsdCents: input.plan.priceCents,
    unitRetailLocalMinor,
    unitTierLocalMinor,
    subtotalLocalMinor,
    promoCode: promo ? cleanPromo : null,
    promoDiscountLocalMinor,
    taxableLocalMinor,
    vatRatePct: market.vatRatePct,
    taxLocalMinor,
    totalLocalMinor,
    formattedTotal: formatMoney(totalLocalMinor, market.currency)
  };

  if (input.includeWholesale) {
    // Standard wholesale baseline estimate (55% of retail base until live supplier rate card overrides)
    const estimatedWholesaleUsdCents = Math.round(input.plan.priceCents * 0.55);
    const estimatedWholesaleLocalMinor = Math.round(estimatedWholesaleUsdCents * market.fxRateFromUsd) * quantity;
    const grossMarginPct =
      taxableLocalMinor > 0 ? Number((((taxableLocalMinor - estimatedWholesaleLocalMinor) / taxableLocalMinor) * 100).toFixed(1)) : 0;
    quote.wholesale = {
      estimatedWholesaleUsdCents: estimatedWholesaleUsdCents * quantity,
      estimatedWholesaleLocalMinor,
      grossMarginPct
    };
  }

  return quote;
}
