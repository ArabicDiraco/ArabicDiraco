import { getGlobalCatalog } from '../global/catalogEngine';
import { listMarkets } from '../global/markets';
import { listPartners } from '../global/partnerEngine';
import { orchestrateProviderSelection } from '../global/providerOrchestrator';
import { cgratesAdapterStatus } from './cgratesAdapter';
import { listB2bOrgs } from './resellerHierarchy';
import { listWhiteLabelConfigs } from './whiteLabel';

/**
 * AI-Powered B2B Business Operations Assistant (Next Level 05 — Section 9).
 *
 * Strict Governance:
 * - Operates ONLY through permission-controlled read-only backend APIs.
 * - NEVER modifies financial balances, issues refunds, approves organizations,
 *   or alters production configs. Every sensitive action requires LEVEL_3_HUMAN_APPROVAL.
 */

export type B2bAiTask =
  | 'partner_onboarding_guide'
  | 'product_recommendations'
  | 'wholesale_margin_analysis'
  | 'sales_and_reseller_report'
  | 'api_integration_troubleshoot';

export async function runAiB2bOperations(input: {
  task: B2bAiTask;
  marketCode?: string;
  actor: string;
}) {
  const marketCode = (input.marketCode ?? 'SA').trim().toUpperCase();
  const [orgs, partners, wl, markets, catalog, orch] = await Promise.all([
    listB2bOrgs(),
    listPartners(),
    listWhiteLabelConfigs(),
    listMarkets(true),
    getGlobalCatalog({ marketCode, tier: 'reseller_silver', includeWholesale: true }),
    orchestrateProviderSelection({ countryCode: marketCode, category: 'esim' })
  ]);

  const verifiedOrgs = orgs.filter((o) => o.verificationStatus === 'verified').length;
  const pendingOrgs = orgs.filter((o) => o.verificationStatus === 'pending').length;

  const avgMarginPct =
    catalog.products.length > 0
      ? Number(
          (
            catalog.products.reduce((acc, p) => acc + (p.pricing.wholesale?.grossMarginPct ?? 0), 0) / catalog.products.length
          ).toFixed(1)
        )
      : 0;

  const insights: string[] = [];
  const recommendations: { title: string; requiresHumanApproval: boolean; permissionLevel: string }[] = [];

  switch (input.task) {
    case 'partner_onboarding_guide':
      insights.push(`Organizations registered: ${orgs.length} (${verifiedOrgs} verified, ${pendingOrgs} pending human KYC/KYB review).`);
      insights.push(`Active Partner API credentials: ${partners.filter((p) => p.status === 'active').length} | White-label storefronts: ${wl.length}.`);
      if (pendingOrgs > 0) {
        recommendations.push({
          title: `Review ${pendingOrgs} pending B2B organization(s) manually — AI cannot auto-approve companies.`,
          requiresHumanApproval: true,
          permissionLevel: 'LEVEL_3_HUMAN_APPROVAL'
        });
      }
      break;

    case 'product_recommendations':
      insights.push(`Target market ${marketCode} (${catalog.market.currency}, VAT ${catalog.market.vatRatePct}%) has ${catalog.count} active sellable packages.`);
      insights.push(`Recommended optimal provider for ${marketCode} eSIM: ${orch.selectedProviderId ?? 'manual'} (${orch.reason}).`);
      recommendations.push({
        title: `Lead ${marketCode} B2B distribution with top 3 eSIM/travel bundles via TMF620 Product Catalog.`,
        requiresHumanApproval: false,
        permissionLevel: 'LEVEL_1_OBSERVE'
      });
      break;

    case 'wholesale_margin_analysis':
      insights.push(`Average silver-tier wholesale gross margin in ${marketCode}: ${avgMarginPct}% across ${catalog.count} packages.`);
      insights.push(`External rating engine status: ${cgratesAdapterStatus().configured ? 'CGRateS JSON-RPC active' : 'Telebey native centralized pricing engine'}.`);
      recommendations.push({
        title: 'Any wholesale floor or reseller commission cap adjustment must be approved by FINANCE_ADMIN.',
        requiresHumanApproval: true,
        permissionLevel: 'LEVEL_3_HUMAN_APPROVAL'
      });
      break;

    case 'api_integration_troubleshoot':
      insights.push(`Partner API surface active: /api/v1/partner/* + TM Forum TMF620/622/637 + Developer Portal (/api/v1/developer/portal).`);
      insights.push(`Active markets enabled: ${markets.map((m) => m.countryCode).join(', ')}.`);
      break;

    case 'sales_and_reseller_report':
    default:
      insights.push(`B2B Ecosystem: ${orgs.length} orgs, ${partners.length} API partners, ${wl.length} white-label tenants across ${markets.length} active markets.`);
      insights.push(`Average silver reseller margin (${marketCode}): ${avgMarginPct}%.`);
      break;
  }

  return {
    generatedAt: new Date().toISOString(),
    actor: input.actor,
    task: input.task,
    market: marketCode,
    mutationsExecuted: false,
    autoApprovalBlocked: true,
    balanceModificationBlocked: true,
    insights,
    recommendations,
    guardrails: [
      'AI never modifies financial balances or issues refunds.',
      'AI never approves B2B organizations or alters reseller contracts.',
      'All data retrieved strictly via permission-controlled internal Telebey APIs.'
    ]
  };
}
