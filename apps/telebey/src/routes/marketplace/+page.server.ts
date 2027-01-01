import type { PageServerLoad } from './$types';
import {
  isMarketplaceEnabled,
  listMarketplaceSuppliers,
  searchMarketplaceProducts
} from '$lib/server/marketplace/exchangeCore';
import { MARKETPLACE_AI_AGENTS } from '$lib/server/marketplace/marketplaceAiAgents';

export const load: PageServerLoad = async () => {
  const enabled = isMarketplaceEnabled();
  const [suppliers, products] = enabled
    ? await Promise.all([
        listMarketplaceSuppliers('verified'),
        searchMarketplaceProducts({ includeConfidentialWholesale: false })
      ])
    : [[], []];

  return {
    enabled,
    suppliers: suppliers.map((s) => ({
      id: s.id,
      companyName: s.companyName,
      category: s.category,
      supportedCountries: s.supportedCountries,
      uptimePct: s.uptimePct,
      activationSuccessPct: s.activationSuccessPct,
      avgLatencyMs: s.avgLatencyMs,
      reliabilityScore: s.reliabilityScore
    })),
    products,
    aiAgents: MARKETPLACE_AI_AGENTS
  };
};
