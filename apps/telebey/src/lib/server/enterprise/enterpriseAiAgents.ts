import { randomUUID } from 'node:crypto';
import { estimateTokenCostUsd, selectModelRoute } from '../ai/modelRouter';
import { recordAiTrace } from '../ai/observability';
import { assertNotAiPrivilegeEscalation } from '../core/rbac';
import { createApprovalRequest } from '../superadmin/governance';
import { recordTenantAudit } from './tenantCore';
import { getEnterpriseDashboardSnapshot } from './whiteLabelCatalogAndBilling';

/**
 * 9 Specialized Enterprise White-Label AI Agents (Next Level 12 — Section 11).
 *
 * Strictly tenant-isolated: every agent only inspects the authorized `tenantId` snapshot.
 * Never accesses raw cross-tenant DB tables or executes financial/production mutations autonomously.
 */

export type EnterpriseAiAgentId =
  | 'enterprise_onboarding'
  | 'whitelabel_config'
  | 'telecom_product'
  | 'pricing_intelligence'
  | 'reseller_management'
  | 'partner_support'
  | 'billing_analysis'
  | 'security_monitoring'
  | 'partner_performance';

export const ENTERPRISE_AI_AGENTS: Array<{ id: EnterpriseAiAgentId; name: string; focus: string }> = [
  { id: 'enterprise_onboarding', name: 'Enterprise Onboarding Agent', focus: 'Partner readiness, DNS verification, and residency checklist' },
  { id: 'whitelabel_config', name: 'White-Label Configuration Agent', focus: 'Brand colors, domain TLS, legal links, and mobile store checklist' },
  { id: 'telecom_product', name: 'Telecom Product Agent', focus: 'eSIM/SIM catalog gaps and regional coverage recommendations' },
  { id: 'pricing_intelligence', name: 'Pricing Intelligence Agent', focus: 'Wholesale vs retail margin health and reseller split analysis' },
  { id: 'reseller_management', name: 'Reseller Management Agent', focus: 'Reseller hierarchy performance, depth compliance, and anomaly flags' },
  { id: 'partner_support', name: 'Partner Support Agent', focus: 'Tenant API integration troubleshooting and error explanations' },
  { id: 'billing_analysis', name: 'Billing Analysis Agent', focus: 'Partner revenue, platform fees, commissions, and double-entry reconciliation' },
  { id: 'security_monitoring', name: 'Security Monitoring Agent', focus: 'Tenant API key posture, audit trail review, and fraud alerts' },
  { id: 'partner_performance', name: 'Partner Performance Agent', focus: 'Executive KPI report for the tenant brand' }
];

export async function runEnterpriseAiAgent(input: {
  tenantId: string;
  agentId: EnterpriseAiAgentId;
  prompt: string;
  actor: string;
}) {
  const started = performance.now();
  const prompt = input.prompt.trim().slice(0, 800);
  assertNotAiPrivilegeEscalation('ai_agent', prompt);

  // Strictly scoped to this single tenant's snapshot
  const snap = await getEnterpriseDashboardSnapshot(input.tenantId);
  const route = selectModelRoute({ tier: 'balanced', containsSensitiveData: true });
  const findings: string[] = [];
  const recommendations: string[] = [];

  switch (input.agentId) {
    case 'enterprise_onboarding': {
      findings.push(`Tenant ${snap.tenant.companyName} status=${snap.tenant.status}, residency=${snap.tenant.dataResidencyRegion}.`);
      findings.push(`Verified domains: ${snap.overview.verifiedDomains}/${snap.domains.length} | Active products: ${snap.overview.activeProducts}.`);
      if (snap.tenant.status !== 'active') recommendations.push('Complete Super Admin KYB approval before issuing production API credentials.');
      if (snap.overview.verifiedDomains === 0) recommendations.push('Publish DNS TXT verification record and CNAME to edge.whitelabel.telebey.com.');
      break;
    }
    case 'whitelabel_config': {
      findings.push(
        snap.brand
          ? `Brand "${snap.brand.brandName}" configured (${snap.brand.primaryColor}/${snap.brand.secondaryColor}, languages: ${snap.brand.languages.join(', ')}).`
          : 'Brand identity has not been configured yet.'
      );
      if (!snap.brand?.legalPages?.privacyUrl) recommendations.push('Configure localized Terms & Privacy URLs before App Store / Play Store submission.');
      recommendations.push('Use a separate partner Apple Developer Organization account per App Store Guideline 4.2.6 for branded iOS apps.');
      break;
    }
    case 'telecom_product': {
      findings.push(`Tenant catalog has ${snap.products.length} product(s) mapped to providers: ${snap.tenant.assignedProviders.join(', ')}.`);
      if (snap.products.length < 3) recommendations.push('Add Country eSIM (SA/AE), Regional GCC/Europe, and Global travel packages for higher conversion.');
      break;
    }
    case 'pricing_intelligence': {
      const avgMarginPct =
        snap.products.length > 0
          ? Number(
              (
                snap.products.reduce((s, p) => s + (p.retailPriceMinor > 0 ? (p.partnerMarginMinor / p.retailPriceMinor) * 100 : 0), 0) /
                snap.products.length
              ).toFixed(1)
            )
          : 0;
      findings.push(`Average gross partner margin across ${snap.products.length} product(s): ${avgMarginPct}%.`);
      if (avgMarginPct < 20 && snap.products.length > 0) recommendations.push('Review retail markup to ensure margin covers platform fees and reseller commissions.');
      break;
    }
    case 'reseller_management': {
      findings.push(`Active child resellers: ${snap.resellers.length} (max allowed hierarchy depth: ${snap.tenant.maxResellerDepth}).`);
      findings.push(`Flagged sales/anomalies: ${snap.overview.fraudAlertsCount}.`);
      break;
    }
    case 'partner_support': {
      findings.push(`Active tenant API credentials: ${snap.apiCredentials.filter((k) => k.status === 'active').length}.`);
      recommendations.push('Authenticate partner API calls with Authorization: Bearer tbe_<env>_... and verify HMAC signatures on webhooks.');
      break;
    }
    case 'billing_analysis': {
      findings.push(
        `Gross revenue: ${(snap.overview.grossRevenueMinor / 100).toFixed(2)} ${snap.overview.currency} | Wholesale: ${(snap.overview.wholesaleCostMinor / 100).toFixed(2)} | Platform fees: ${(snap.overview.platformFeesMinor / 100).toFixed(2)} | Reseller commissions: ${(snap.overview.resellerCommissionsMinor / 100).toFixed(2)} | Net margin: ${(snap.overview.partnerNetMarginMinor / 100).toFixed(2)}.`
      );
      break;
    }
    case 'security_monitoring': {
      findings.push(`Tenant audit events recorded: ${snap.auditLogs.length} | Active API keys: ${snap.apiCredentials.length} | Fraud flags: ${snap.overview.fraudAlertsCount}.`);
      recommendations.push('Rotate sandbox and production tenant keys quarterly and enforce MFA for all org_owner and finance roles.');
      break;
    }
    case 'partner_performance': {
      findings.push(
        `KPI summary for ${snap.tenant.companyName}: ${snap.overview.totalSalesCount} sales, ${snap.overview.activeCustomers} customers, ${snap.overview.activeResellers} resellers, net margin ${(snap.overview.partnerNetMarginMinor / 100).toFixed(2)} ${snap.overview.currency}.`
      );
      break;
    }
  }

  let approvalRequest = null;
  if (/\b(suspend|refund|transfer|waive\s+fee|change\s+wholesale|delete\s+tenant|payout)\b/i.test(prompt)) {
    approvalRequest = await createApprovalRequest({
      requestedBy: `enterprise-ai:${input.agentId} (${input.actor})`,
      requesterType: 'ai_agent',
      category: 'financial',
      title: `Human Approval Required for Tenant ${input.tenantId} (${input.agentId})`,
      proposedAction: prompt,
      affectedResource: `tenant:${input.tenantId}`,
      riskLevel: 'high'
    });
  }

  const latencyMs = Number((performance.now() - started).toFixed(2));
  const inTok = Math.max(40, Math.ceil(prompt.length / 4) + 100);
  const outTok = Math.max(50, Math.ceil(findings.join(' ').length / 4) + 60);

  await recordAiTrace({
    traceId: `ent_${randomUUID().slice(0, 10)}`,
    agentId: `enterprise:${input.agentId}`,
    promptVersion: 'ent-v1.0',
    modelId: route.selected.id,
    inputTokens: inTok,
    outputTokens: outTok,
    costUsd: estimateTokenCostUsd(route.selected, inTok, outTok),
    latencyMs,
    toolCalls: ['enterprise.dashboard.tenant_scoped'],
    status: approvalRequest ? 'awaiting_approval' : 'succeeded',
    approvalRequested: Boolean(approvalRequest)
  });

  await recordTenantAudit(input.tenantId, input.actor, `ai.${input.agentId}`, `tenant:${input.tenantId}`, prompt.slice(0, 140));

  return {
    tenantId: input.tenantId,
    agentId: input.agentId,
    isolatedToTenant: true,
    mutationsExecuted: false,
    findings,
    recommendations,
    approvalRequest,
    modelUsed: route.selected.id
  };
}
