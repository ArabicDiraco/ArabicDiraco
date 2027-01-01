import { cached } from '../fastCache';
import { listPlans, type ApiPlan } from '../telebeyStore';
import { getMarket } from './markets';
import { calculatePlanPrice, type PricingQuote, type PricingTier } from './pricingEngine';
import type { TelecomProductCategory } from './providerOrchestrator';

/**
 * Global Telecom Product Catalog Engine (Next Level 04 — Section 4).
 * Reuses existing `telebey_plans` (`listPlans`) as single source of truth and enriches
 * each product with global telecom categories, multi-currency pricing, tax rules,
 * network operator coverage, and compatible provider metadata.
 */

export const ALL_PRODUCT_CATEGORIES: TelecomProductCategory[] = [
  'esim',
  'physical_sim',
  'mobile_data',
  'voice',
  'sms',
  'international_roaming',
  'local_number',
  'international_number',
  'business_connectivity',
  'travel_connectivity'
];

const MARKET_OPERATORS: Record<string, string[]> = {
  SA: ['STC', 'Mobily', 'Zain KSA'],
  AE: ['du', 'Etisalat (e&)'],
  NL: ['KPN', 'Vodafone NL', 'Odido'],
  BE: ['Proximus', 'Orange BE', 'BASE'],
  EU: ['Tier-1 EU Roaming Partners'],
  INTL: ['190+ Global Roaming Operators']
};

export interface GlobalCatalogProduct {
  id: string;
  code: string;
  name: string;
  description: string;
  kind: ApiPlan['kind'];
  coverage: ApiPlan['coverage'];
  categories: TelecomProductCategory[];
  dataLabel: string;
  dataLimitMb: number;
  validityDays: number;
  countries: string[];
  networkOperators: string[];
  compatibleProviders: string[];
  pricing: PricingQuote;
  popular: boolean;
  isActive: boolean;
}

function inferCategories(plan: ApiPlan): TelecomProductCategory[] {
  const cats = new Set<TelecomProductCategory>(['mobile_data']);
  if (plan.kind === 'homenet') {
    cats.add('physical_sim');
    cats.add('business_connectivity');
  } else {
    cats.add('esim');
    cats.add('physical_sim');
  }
  if (plan.coverage === 'regional' || plan.coverage === 'global') {
    cats.add('international_roaming');
    cats.add('travel_connectivity');
  }
  if (/business|enterprise|pro|unlimited/i.test(`${plan.name} ${plan.description}`)) {
    cats.add('business_connectivity');
  }
  if (/voice|call|minute/i.test(`${plan.name} ${plan.description} ${plan.features.join(' ')}`)) {
    cats.add('voice');
    cats.add('local_number');
  }
  if (/sms|text/i.test(`${plan.name} ${plan.description} ${plan.features.join(' ')}`)) {
    cats.add('sms');
  }
  return [...cats];
}

export async function getGlobalCatalog(opts: {
  marketCode?: string | null;
  category?: TelecomProductCategory | null;
  tier?: PricingTier;
  promoCode?: string | null;
  includeWholesale?: boolean;
}) {
  const market = await getMarket(opts.marketCode);
  const tier = opts.tier ?? 'retail';
  const cacheKey = `global:catalog:${market.countryCode}:${opts.category ?? 'all'}:${tier}:${opts.promoCode ?? ''}:${opts.includeWholesale ? 'w' : 'r'}`;

  return cached(cacheKey, 20_000, async () => {
    const plans = (await listPlans()).filter((p) => p.isActive);
    const products: GlobalCatalogProduct[] = [];

    for (const plan of plans) {
      const categories = inferCategories(plan);
      if (opts.category && !categories.includes(opts.category)) continue;

      const pricing = await calculatePlanPrice({
        plan,
        marketCode: market.countryCode,
        tier,
        quantity: 1,
        promoCode: opts.promoCode,
        includeWholesale: opts.includeWholesale
      });

      products.push({
        id: plan.id,
        code: plan.code,
        name: plan.name,
        description: plan.description,
        kind: plan.kind,
        coverage: plan.coverage,
        categories,
        dataLabel: plan.dataLabel,
        dataLimitMb: plan.dataLimitMb,
        validityDays: plan.validityDays,
        countries: plan.countries,
        networkOperators: MARKET_OPERATORS[market.countryCode] ?? MARKET_OPERATORS.INTL,
        compatibleProviders: market.preferredProviders,
        pricing,
        popular: plan.popular,
        isActive: plan.isActive
      });
    }

    return {
      market: {
        countryCode: market.countryCode,
        name: market.name,
        currency: market.currency,
        vatRatePct: market.vatRatePct,
        launchStage: market.launchStage,
        languages: market.languages
      },
      supportedCategories: ALL_PRODUCT_CATEGORIES,
      count: products.length,
      products
    };
  });
}
