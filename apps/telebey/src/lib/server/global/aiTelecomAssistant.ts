import { asyncQueueSummary } from '../core/jobQueue';
import { controlCenterSnapshot } from '../ops/controlCenter';
import { evaluateOpsPermission } from '../ops/permissions';
import { getPlatformStats, listOrders, listPlans, listSims } from '../telebeyStore';
import { listMarkets } from './markets';

/**
 * AI Telecom Operations Assistant (Next Level 04 — Section 14).
 *
 * Strictly governed:
 * - Retrieves live data ONLY through controlled internal APIs.
 * - Masks customer PII (emails, phone numbers, ICCIDs) before surfacing summaries.
 * - NEVER directly mutates financial records, activates paid services, deletes accounts,
 *   or modifies production configurations without explicit LEVEL_3_HUMAN_APPROVAL.
 */

export type AssistantQueryType =
  | 'system_health'
  | 'failed_subscriptions'
  | 'provisioning_issues'
  | 'provider_performance'
  | 'api_traffic'
  | 'billing_discrepancies'
  | 'executive_report';

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '[masked]';
  return `${local.slice(0, 2)}***@${domain}`;
}

function maskIccid(iccid: string): string {
  if (!iccid || iccid.length < 8) return '****';
  return `${iccid.slice(0, 6)}****${iccid.slice(-4)}`;
}

export async function runAiTelecomAssistant(input: {
  queryType: AssistantQueryType;
  question?: string;
  actor: string;
}) {
  const perm = evaluateOpsPermission('incident.analyze');
  const [ops, stats, sims, orders, plans, queue, markets] = await Promise.all([
    controlCenterSnapshot(),
    getPlatformStats(),
    listSims(),
    listOrders(),
    listPlans(),
    asyncQueueSummary(),
    listMarkets(false)
  ]);

  const blockedOrPendingSims = sims.filter((s) => s.status === 'blocked' || s.status === 'pending');
  const expiredSims = sims.filter((s) => s.expiresAt && Date.parse(s.expiresAt) < Date.now());
  const failedOrRefundedOrders = orders.filter((o) => o.status === 'cancelled' || (o.refundedCents ?? 0) > 0);

  // Detect any billing/pricing discrepancies (e.g., paid orders with $0 total or mismatched item sums)
  const billingAnomalies = orders
    .filter((o) => {
      const sum = o.items.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0);
      return Math.abs(sum - o.totalCents) > 0;
    })
    .slice(0, 10)
    .map((o) => ({
      orderId: o.id,
      customer: maskEmail(o.userEmail),
      recordedTotalCents: o.totalCents,
      computedItemsCents: o.items.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0),
      status: o.status
    }));

  const findings: string[] = [];
  const recommendedActions: { action: string; permissionLevel: string; requiresHumanApproval: boolean }[] = [];

  switch (input.queryType) {
    case 'system_health':
      findings.push(`Overall health: ${ops.overallStatus} (${ops.overallHealthScore}/100 across ${ops.componentCount} components).`);
      findings.push(`Active incidents: P0=${ops.incidents.activeBySeverity.P0}, P1=${ops.incidents.activeBySeverity.P1}, P2=${ops.incidents.activeBySeverity.P2}.`);
      findings.push(`Security posture: ${ops.securityOperations.posture} (${ops.securityOperations.postureScore}/100), log chain intact=${ops.securityOperations.controls.tamperEvidentLogChainIntact}.`);
      break;

    case 'failed_subscriptions':
      findings.push(`Total SIM/eSIM lines: ${sims.length} (pending/blocked: ${blockedOrPendingSims.length}, expired: ${expiredSims.length}).`);
      findings.push(`Dead-letter async provisioning jobs: ${queue.counts.dead_letter ?? 0}.`);
      if (blockedOrPendingSims.length > 0) {
        recommendedActions.push({
          action: 'Inspect pending/blocked lines and retry eligible safe jobs (queue.retry_safe_jobs).',
          permissionLevel: 'LEVEL_2_CONTROLLED',
          requiresHumanApproval: false
        });
      }
      break;

    case 'provisioning_issues':
      findings.push(`Active telecom provider: ${ops.providerResilience.activeProviderId} (errors=${ops.providerResilience.providerErrorsTotal}).`);
      findings.push(`Async queue: pending=${queue.counts.pending ?? 0}, processing=${queue.counts.processing ?? 0}, dead_letter=${queue.counts.dead_letter ?? 0}.`);
      findings.push(`Custom SPN TELEBEY verified=${ops.providerResilience.spnGate.verified} (Dubai du & Etisalat real eSIM gate active).`);
      break;

    case 'provider_performance':
      for (const p of ops.providerResilience.providers) {
        findings.push(`${p.id} (${p.status}): health=${p.healthScore}/100, circuit=${p.circuitState}, configured=${p.configured}.`);
      }
      break;

    case 'api_traffic':
      findings.push(`Auth 401/403 rejections: ${ops.securityOperations.signals.unauthorizedHttpRejections}, webhook rejections: ${ops.securityOperations.signals.webhookSignatureFailures}.`);
      findings.push(`Avg API latency: ${ops.capacity.current.httpAvgLatencyMs}ms across ${ops.capacity.current.httpRequestsTotal} requests.`);
      break;

    case 'billing_discrepancies':
      findings.push(`Inspected ${orders.length} orders: ${billingAnomalies.length} arithmetic discrepancy(ies), ${failedOrRefundedOrders.length} failed/refunded/cancelled order(s).`);
      if (billingAnomalies.length > 0) {
        recommendedActions.push({
          action: 'Escalate discrepancy to FINANCE_ADMIN in Slack (#finance) — AI cannot alter financial records.',
          permissionLevel: 'LEVEL_3_HUMAN_APPROVAL',
          requiresHumanApproval: true
        });
      }
      break;

    case 'executive_report':
    default:
      findings.push(`Platform health ${ops.overallHealthScore}/100 (${ops.overallStatus}) | ${markets.filter((m) => m.enabled).length} active markets (primary: SA).`);
      findings.push(`Catalog: ${plans.filter((p) => p.isActive).length} active packages | Orders: ${stats.ordersTotal} | Active SIMs: ${stats.simsActive}.`);
      findings.push(`Security posture: ${ops.securityOperations.postureScore}/100 | DR status: ${ops.disasterRecovery.status}.`);
      break;
  }

  return {
    generatedAt: new Date().toISOString(),
    requestedBy: input.actor,
    queryType: input.queryType,
    question: input.question ?? null,
    permissionLevel: perm.policy.level,
    piiProtected: true,
    mutationsExecuted: false,
    findings,
    samples: {
      flaggedSubscriptions: blockedOrPendingSims.slice(0, 5).map((s) => ({
        id: s.id,
        iccidMasked: maskIccid(s.iccid),
        customerMasked: maskEmail(s.userEmail),
        status: s.status
      })),
      billingAnomalies
    },
    recommendedActions,
    guardrails: [
      'Read-only analysis through internal Telebey backend APIs.',
      'Customer emails and ICCIDs are masked automatically.',
      'Zero direct changes to financial records, paid activations, accounts, or production configs.'
    ]
  };
}
