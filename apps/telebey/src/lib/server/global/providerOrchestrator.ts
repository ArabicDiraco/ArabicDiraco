import { providerResilienceSnapshot } from '../ops/providerResilience';
import { getMarket } from './markets';

/**
 * Intelligent Telecom Provider Orchestration Engine (Next Level 04 — Section 5).
 * Builds directly on top of existing switchable adapters (`providers/engine.ts`) and
 * live circuit-breaker / health scores (`ops/providerResilience.ts`) without replacing them.
 *
 * Hard safety rules:
 * 1. Never selects a capability-incompatible provider.
 * 2. Never switches providers in the middle of an active customer transaction without reconciliation.
 */

export type TelecomProductCategory =
  | 'esim'
  | 'physical_sim'
  | 'mobile_data'
  | 'voice'
  | 'sms'
  | 'international_roaming'
  | 'local_number'
  | 'international_number'
  | 'business_connectivity'
  | 'travel_connectivity';

interface ProviderProfile {
  id: string;
  supportedCategories: TelecomProductCategory[];
  strongRegions: string[];
  wholesaleCostIndex: number; // Lower = cheaper wholesale cost (1..10)
  provisioningSuccessPct: number;
  typicalLatencyMs: number;
}

const PROVIDER_PROFILES: Record<string, ProviderProfile> = {
  firsty: {
    id: 'firsty',
    supportedCategories: ['esim', 'mobile_data', 'international_roaming', 'travel_connectivity', 'business_connectivity'],
    strongRegions: ['SA', 'AE', 'NL', 'BE', 'EU', 'INTL'],
    wholesaleCostIndex: 4,
    provisioningSuccessPct: 98.5,
    typicalLatencyMs: 220
  },
  miragetel: {
    id: 'miragetel',
    supportedCategories: ['esim', 'mobile_data', 'international_roaming', 'travel_connectivity', 'business_connectivity'],
    strongRegions: ['SA', 'AE', 'GCC', 'EU', 'INTL'],
    wholesaleCostIndex: 5,
    provisioningSuccessPct: 97.2,
    typicalLatencyMs: 280
  },
  telnyx: {
    id: 'telnyx',
    supportedCategories: ['esim', 'physical_sim', 'mobile_data', 'voice', 'sms', 'local_number', 'international_number', 'business_connectivity'],
    strongRegions: ['NL', 'BE', 'EU', 'INTL', 'SA'],
    wholesaleCostIndex: 6,
    provisioningSuccessPct: 99.1,
    typicalLatencyMs: 180
  },
  zetexa: {
    id: 'zetexa',
    supportedCategories: ['esim', 'mobile_data', 'international_roaming', 'travel_connectivity'],
    strongRegions: ['SA', 'AE', 'EU', 'INTL'],
    wholesaleCostIndex: 3,
    provisioningSuccessPct: 96.8,
    typicalLatencyMs: 310
  },
  sudarva: {
    id: 'sudarva',
    supportedCategories: ['esim', 'physical_sim', 'mobile_data', 'travel_connectivity', 'business_connectivity'],
    strongRegions: ['AE', 'SA', 'INTL'],
    wholesaleCostIndex: 5,
    provisioningSuccessPct: 96.0,
    typicalLatencyMs: 340
  },
  mock: {
    id: 'mock',
    supportedCategories: [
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
    ],
    strongRegions: ['SA', 'AE', 'NL', 'BE', 'EU', 'INTL'],
    wholesaleCostIndex: 1,
    provisioningSuccessPct: 100,
    typicalLatencyMs: 12
  }
};

export interface OrchestrationRequest {
  countryCode: string;
  category: TelecomProductCategory;
  activeTransactionId?: string | null;
  currentTransactionProvider?: string | null;
  commercialPriority?: 'balanced' | 'lowest_cost' | 'highest_reliability';
}

export interface RankedProviderCandidate {
  providerId: string;
  name: string;
  eligible: boolean;
  disqualificationReason?: string;
  score: number;
  healthScore: number;
  circuitState: string;
  marketPreferred: boolean;
  configured: boolean;
  wholesaleCostIndex: number;
  provisioningSuccessPct: number;
  estimatedLatencyMs: number;
}

export async function orchestrateProviderSelection(input: OrchestrationRequest) {
  const countryCode = input.countryCode.trim().toUpperCase();
  const [market, resilience] = await Promise.all([getMarket(countryCode), providerResilienceSnapshot(false)]);

  // Hard Rule 2: Never switch providers in the middle of an active customer transaction!
  if (input.activeTransactionId && input.currentTransactionProvider) {
    return {
      countryCode,
      category: input.category,
      lockedToActiveTransaction: true,
      selectedProviderId: input.currentTransactionProvider,
      reason: `Transaction "${input.activeTransactionId}" is locked to provider "${input.currentTransactionProvider}". Reconcile or complete transaction before changing providers.`,
      candidates: [] as RankedProviderCandidate[]
    };
  }

  const priority = input.commercialPriority ?? 'balanced';
  const costWeight = priority === 'lowest_cost' ? 35 : priority === 'highest_reliability' ? 10 : 20;
  const relWeight = priority === 'highest_reliability' ? 50 : priority === 'lowest_cost' ? 25 : 40;

  const candidates: RankedProviderCandidate[] = resilience.providers.map((p) => {
    const profile = PROVIDER_PROFILES[p.id];
    if (!profile) {
      return {
        providerId: p.id,
        name: p.name,
        eligible: false,
        disqualificationReason: 'Missing capability profile metadata.',
        score: 0,
        healthScore: p.healthScore,
        circuitState: p.circuitState,
        marketPreferred: false,
        configured: p.configured,
        wholesaleCostIndex: 10,
        provisioningSuccessPct: 0,
        estimatedLatencyMs: 9999
      };
    }

    // Hard Rule 1: Never select a capability-incompatible provider
    if (!profile.supportedCategories.includes(input.category)) {
      return {
        providerId: p.id,
        name: p.name,
        eligible: false,
        disqualificationReason: `Provider "${p.id}" does not support product category "${input.category}".`,
        score: 0,
        healthScore: p.healthScore,
        circuitState: p.circuitState,
        marketPreferred: market.preferredProviders.includes(p.id),
        configured: p.configured,
        wholesaleCostIndex: profile.wholesaleCostIndex,
        provisioningSuccessPct: profile.provisioningSuccessPct,
        estimatedLatencyMs: p.latencyMs ?? profile.typicalLatencyMs
      };
    }

    if (p.circuitState === 'OPEN') {
      return {
        providerId: p.id,
        name: p.name,
        eligible: false,
        disqualificationReason: `Circuit breaker is OPEN for "${p.id}" (${p.consecutiveFailures} failures).`,
        score: 0,
        healthScore: p.healthScore,
        circuitState: p.circuitState,
        marketPreferred: market.preferredProviders.includes(p.id),
        configured: p.configured,
        wholesaleCostIndex: profile.wholesaleCostIndex,
        provisioningSuccessPct: profile.provisioningSuccessPct,
        estimatedLatencyMs: p.latencyMs ?? profile.typicalLatencyMs
      };
    }

    const marketPreferred = market.preferredProviders.includes(p.id);
    const regionBonus = profile.strongRegions.includes(countryCode) ? 15 : 5;
    const prefBonus = marketPreferred ? 10 : 0;
    const configuredBonus = p.configured ? 15 : 0;
    const costScore = ((11 - profile.wholesaleCostIndex) / 10) * costWeight;
    const reliabilityScore = ((p.healthScore * 0.6 + profile.provisioningSuccessPct * 0.4) / 100) * relWeight;
    const latencyPenalty = Math.min(10, Math.round((p.latencyMs ?? profile.typicalLatencyMs) / 100));

    const score = Number(Math.max(1, regionBonus + prefBonus + configuredBonus + costScore + reliabilityScore - latencyPenalty).toFixed(1));

    return {
      providerId: p.id,
      name: p.name,
      eligible: true,
      score,
      healthScore: p.healthScore,
      circuitState: p.circuitState,
      marketPreferred,
      configured: p.configured,
      wholesaleCostIndex: profile.wholesaleCostIndex,
      provisioningSuccessPct: profile.provisioningSuccessPct,
      estimatedLatencyMs: p.latencyMs ?? profile.typicalLatencyMs
    };
  });

  candidates.sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score);
  const selected = candidates.find((c) => c.eligible) ?? null;

  return {
    countryCode,
    marketCurrency: market.currency,
    category: input.category,
    commercialPriority: priority,
    lockedToActiveTransaction: false,
    selectedProviderId: selected?.providerId ?? null,
    reason: selected
      ? `Selected "${selected.providerId}" (score ${selected.score}) based on capability compatibility, ${countryCode} coverage, circuit health, and ${priority} commercial weighting.`
      : `No compatible healthy provider available for category "${input.category}" in "${countryCode}".`,
    candidates
  };
}
