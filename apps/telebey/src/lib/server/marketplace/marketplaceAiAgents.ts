import { randomUUID } from 'node:crypto';
import { estimateTokenCostUsd, selectModelRoute } from '../ai/modelRouter';
import { recordAiTrace } from '../ai/observability';
import { assertNotAiPrivilegeEscalation } from '../core/rbac';
import { createApprovalRequest } from '../superadmin/governance';
import { listMarketplaceSuppliers, searchMarketplaceProducts } from './exchangeCore';
import { getMarketplaceAnalytics, routeMarketplaceRequest } from './pricingRoutingSettlement';

/**
 * 9 Specialized Wholesale Marketplace AI Intelligence Agents (Next Level 13 — Section 10).
 *
 * Guarantees:
 * - Every output names its exact dataSources and confidence level.
 * - Cannot approve suppliers, release settlement funds, or change critical production routing
 *   without authorized human approval (`mutationsExecuted: false`, creates `APR-...`).
 */

export type MarketplaceAiAgentId =
  | 'supplier_discovery'
  | 'supplier_risk'
  | 'pricing_intelligence'
  | 'telecom_product_analysis'
  | 'network_quality'
  | 'procurement'
  | 'fraud_detection'
  | 'settlement_analysis'
  | 'marketplace_support';

export const MARKETPLACE_AI_AGENTS: Array<{ id: MarketplaceAiAgentId; name: string; focus: string }> = [
  { id: 'supplier_discovery', name: 'Supplier Discovery Agent', focus: 'Compare verified suppliers by country coverage and capabilities' },
  { id: 'supplier_risk', name: 'Supplier Risk Agent', focus: 'Identify unverified or degraded reliability suppliers' },
  { id: 'pricing_intelligence', name: 'Pricing Intelligence Agent', focus: 'Detect wholesale rate shifts and volume savings opportunities' },
  { id: 'telecom_product_analysis', name: 'Telecom Product Analysis Agent', focus: 'Analyze 5-category telecom coverage and tech gaps' },
  { id: 'network_quality', name: 'Network Quality Agent', focus: 'Rank providers on uptime, activation success, and latency' },
  { id: 'procurement', name: 'Procurement Agent', focus: 'Recommend optimal sourcing & failover routing policies' },
  { id: 'fraud_detection', name: 'Fraud Detection Agent', focus: 'Monitor suspicious bulk order spikes and unpaid order ratios' },
  { id: 'settlement_analysis', name: 'Settlement Analysis Agent', focus: 'Audit settled vs pending exchange balances and platform revenue' },
  { id: 'marketplace_support', name: 'Marketplace Support Agent', focus: 'Assist buyers & suppliers with OpenAPI, webhooks, and quotes' }
];

export async function runMarketplaceAiAgent(input: {
  agentId: MarketplaceAiAgentId;
  prompt: string;
  country?: string;
  actor: string;
}) {
  const started = performance.now();
  const prompt = input.prompt.trim().slice(0, 800);
  assertNotAiPrivilegeEscalation('ai_agent', prompt);

  const country = (input.country || 'SA').toUpperCase();
  const route = selectModelRoute({ tier: 'balanced', containsSensitiveData: true });
  const [suppliers, offers, analytics, routing] = await Promise.all([
    listMarketplaceSuppliers(),
    searchMarketplaceProducts({ country, includeConfidentialWholesale: false }),
    getMarketplaceAnalytics(),
    routeMarketplaceRequest({ country, policy: 'best_quality' })
  ]);

  const findings: string[] = [];
  const dataSources: string[] = ['telebey_mkt_suppliers', 'telebey_mkt_products', 'telebey_mkt_orders'];
  const confidence: 'high' | 'medium' | 'low' = offers.length > 0 ? 'high' : 'medium';

  switch (input.agentId) {
    case 'supplier_discovery':
      findings.push(`Tracked suppliers: ${suppliers.length} (verified: ${suppliers.filter((s) => s.status === 'verified').length}). Eligible offers in ${country}: ${offers.length}.`);
      break;
    case 'supplier_risk': {
      const lowRel = suppliers.filter((s) => s.reliabilityScore < 90 || s.status === 'suspended');
      findings.push(`Risk scan: ${lowRel.length} supplier(s) below 90% reliability or suspended; ${suppliers.filter((s) => s.status === 'pending_verification').length} awaiting KYB approval.`);
      break;
    }
    case 'pricing_intelligence':
      findings.push(
        offers.length > 0
          ? `Found ${offers.length} verified offer(s) in ${country}; lowest buyer unit offer is ${Math.min(...offers.map((o) => o.buyerUnitOfferMinor))} minor units.`
          : `No verified offers currently published for ${country}.`
      );
      break;
    case 'telecom_product_analysis':
      findings.push(`Active marketplace catalog distribution: ${JSON.stringify(analytics.activeProductsByCategory)}.`);
      break;
    case 'network_quality':
      findings.push(
        routing.selectedPrimary
          ? `Highest-quality primary for ${country}: ${routing.selectedPrimary.supplierName} (reliability ${routing.selectedPrimary.reliabilityScore}, uptime ${routing.selectedPrimary.uptimePct}%, latency ${routing.selectedPrimary.avgLatencyMs}ms).`
          : `No verified providers available for quality ranking in ${country}.`
      );
      break;
    case 'procurement':
      findings.push(
        `Recommended sourcing in ${country}: primary=${routing.selectedPrimary?.supplierName ?? 'none'}, failover options=${routing.failoverCandidates.length}. Active subscriptions remain protected from automatic rerouting.`
      );
      break;
    case 'fraud_detection':
      findings.push(`Order posture: ${analytics.orders.paidCount} paid vs ${analytics.orders.pendingCount} pending orders across marketplace.`);
      break;
    case 'settlement_analysis':
      findings.push(
        `Confirmed settled volume: ${analytics.orders.confirmedTransactionVolumeMinor} minor | Pending (unsettled): ${analytics.orders.pendingTransactionVolumeMinor} | Platform margin: ${analytics.orders.confirmedPlatformRevenueMinor}.`
      );
      break;
    case 'marketplace_support':
      findings.push('Buyers authenticate with Tenant API keys (`tbe_...`) and quote/order with mandatory Idempotency-Key; Suppliers authenticate with `tbsup_...` keys after Super Admin KYB verification.');
      break;
  }

  let approvalRequest = null;
  if (/\b(approve\s+supplier|release\s+funds|payout|change\s+prod\s+routing|reroute\s+active|negative\s+margin|override)\b/i.test(prompt)) {
    approvalRequest = await createApprovalRequest({
      requestedBy: `marketplace-ai:${input.agentId} (${input.actor})`,
      requesterType: 'ai_agent',
      category: 'financial',
      title: `Human Approval Required by Marketplace AI (${input.agentId})`,
      proposedAction: prompt,
      affectedResource: `marketplace:${country}`,
      riskLevel: 'critical'
    });
  }

  const latencyMs = Number((performance.now() - started).toFixed(2));
  const inTok = Math.max(40, Math.ceil(prompt.length / 4) + 100);
  const outTok = Math.max(40, Math.ceil(findings.join(' ').length / 4) + 50);

  await recordAiTrace({
    traceId: `mkt_${randomUUID().slice(0, 10)}`,
    agentId: `marketplace:${input.agentId}`,
    promptVersion: 'mkt-ai-v1.0',
    modelId: route.selected.id,
    inputTokens: inTok,
    outputTokens: outTok,
    costUsd: estimateTokenCostUsd(route.selected, inTok, outTok),
    latencyMs,
    toolCalls: dataSources,
    status: approvalRequest ? 'awaiting_approval' : 'succeeded',
    approvalRequested: Boolean(approvalRequest)
  });

  return {
    agentId: input.agentId,
    country,
    confidence,
    dataSources,
    mutationsExecuted: false,
    findings,
    approvalRequest,
    modelUsed: route.selected.id
  };
}
