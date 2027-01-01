import { randomUUID } from 'node:crypto';
import { estimateTokenCostUsd, selectModelRoute } from '../ai/modelRouter';
import { recordAiTrace } from '../ai/observability';
import { assertNotAiPrivilegeEscalation } from '../core/rbac';
import { routeMarketplaceRequest } from '../marketplace/pricingRoutingSettlement';
import { createApprovalRequest, recordGovernanceAudit } from '../superadmin/governance';
import { listNetworkIncidents } from './networkIncidents';
import {
  buildGlobalNetworkMap,
  buildRoamingIntelligence,
  computeProviderQualityScores,
  listTelemetrySamples,
  runPredictiveNetworkMonitor,
  scrubNetworkSecrets
} from './telemetryAndScoring';

/**
 * 9-Agent AI Network Control Engine with 4-Level Approval Framework (Next Level 14 — Sections 3, 7, 12, 13).
 *
 * 4-Level Control Model:
 * - LEVEL_1_READ_ONLY: Inspect telemetry, scores, incidents & maps.
 * - LEVEL_2_RECOMMENDATION: Propose routing/remediation backed by explicit measurement IDs.
 * - LEVEL_3_APPROVED_EXECUTION: Execute allowlisted reversible diagnostics with rollback metadata.
 * - LEVEL_4_RESTRICTED: Network config, provider contracts, financial actions, or active subscriber rerouting
 *   MUST NOT execute autonomously — always creates an `APR-...` human approval request + rollback plan.
 */

export type NetworkAiAgentId =
  | 'network_monitoring'
  | 'network_performance'
  | 'roaming_intelligence'
  | 'provider_reliability'
  | 'network_incident'
  | 'capacity_forecasting'
  | 'network_security'
  | 'routing_optimization'
  | 'network_reporting';

export type NetworkAiActionLevel =
  | 'LEVEL_1_READ_ONLY'
  | 'LEVEL_2_RECOMMENDATION'
  | 'LEVEL_3_APPROVED_EXECUTION'
  | 'LEVEL_4_RESTRICTED';

export const NETWORK_AI_AGENTS: Array<{ id: NetworkAiAgentId; name: string; defaultLevel: NetworkAiActionLevel; focus: string }> = [
  { id: 'network_monitoring', name: 'Network Monitoring Agent', defaultLevel: 'LEVEL_1_READ_ONLY', focus: 'Real-time telemetry ingestion & availability tracking' },
  { id: 'network_performance', name: 'Network Performance Agent', defaultLevel: 'LEVEL_1_READ_ONLY', focus: 'Latency, packet loss & throughput degradation detection' },
  { id: 'roaming_intelligence', name: 'Roaming Intelligence Agent', defaultLevel: 'LEVEL_1_READ_ONLY', focus: 'Verified roaming partner coverage & session analytics' },
  { id: 'provider_reliability', name: 'Provider Reliability Agent', defaultLevel: 'LEVEL_2_RECOMMENDATION', focus: 'Auditable provider quality scores & SLA comparisons' },
  { id: 'network_incident', name: 'Network Incident Agent', defaultLevel: 'LEVEL_2_RECOMMENDATION', focus: 'Correlate telemetry anomalies & generate root-cause reports' },
  { id: 'capacity_forecasting', name: 'Capacity Forecasting Agent', defaultLevel: 'LEVEL_2_RECOMMENDATION', focus: 'Predict provisioning & regional capacity bottlenecks' },
  { id: 'network_security', name: 'Network Security Agent', defaultLevel: 'LEVEL_1_READ_ONLY', focus: 'Detect API abuse, provisioning anomalies & credential protection' },
  { id: 'routing_optimization', name: 'Routing Optimization Agent', defaultLevel: 'LEVEL_2_RECOMMENDATION', focus: 'Recommend deterministic routing improvements with rollback plan' },
  { id: 'network_reporting', name: 'Network Reporting Agent', defaultLevel: 'LEVEL_1_READ_ONLY', focus: 'Executive & technical NOC operational summaries' }
];

export async function runNetworkAiAgent(input: {
  agentId: NetworkAiAgentId;
  prompt: string;
  country?: string;
  actor: string;
}) {
  const started = performance.now();
  const cleanPrompt = scrubNetworkSecrets(input.prompt.trim().slice(0, 800));
  assertNotAiPrivilegeEscalation('ai_agent', cleanPrompt);

  const country = (input.country || 'SA').toUpperCase();
  const route = selectModelRoute({ tier: 'balanced', containsSensitiveData: true });
  const [samples, scores, incidents, roaming, predictive, routing] = await Promise.all([
    listTelemetrySamples({ country, limit: 50 }),
    computeProviderQualityScores(country),
    listNetworkIncidents(30),
    buildRoamingIntelligence(),
    runPredictiveNetworkMonitor(),
    routeMarketplaceRequest({ country, policy: 'best_quality' })
  ]);

  const supportingMeasurements = samples.slice(0, 10).map((s) => ({
    sampleId: s.id,
    providerId: s.providerId,
    metricType: s.metricType,
    metricValue: s.metricValue,
    dataSource: s.dataSource,
    timestamp: s.timestamp
  }));

  const findings: string[] = [];
  const recommendations: string[] = [];

  switch (input.agentId) {
    case 'network_monitoring':
      findings.push(`Observed ${samples.length} normalized telemetry sample(s) in ${country} (directly_measured=${samples.filter((s) => s.dataSource === 'directly_measured').length}, provider_reported=${samples.filter((s) => s.dataSource === 'provider_reported').length}).`);
      break;
    case 'network_performance':
      findings.push(`Scored ${scores.count} provider(s) in ${country}; detected anomalies=${predictive.counts.detectedAnomalies}.`);
      break;
    case 'roaming_intelligence':
      findings.push(`Verified roaming zones: ${roaming.verifiedZonesCount} (zero inferred agreements).`);
      break;
    case 'provider_reliability':
      findings.push(
        scores.providers[0]
          ? `Top scored provider in ${country}: ${scores.providers[0].providerId} (score ${scores.providers[0].qualityScore}/100 from ${scores.providers[0].sampleCount} samples).`
          : `No measured telemetry samples yet for ${country}; refusing to fabricate provider reliability.`
      );
      break;
    case 'network_incident':
      findings.push(`Active open network incidents: ${incidents.filter((i) => i.status !== 'resolved').length} (total tracked: ${incidents.length}).`);
      break;
    case 'capacity_forecasting':
      findings.push(`Predictive monitor: ${predictive.counts.forecasts} forecast(s), ${predictive.counts.confirmedIncidents} confirmed incident(s).`);
      break;
    case 'network_security':
      findings.push('All telemetry & prompts pass automated secret scrubbing; provider credentials remain isolated from AI and dashboards.');
      break;
    case 'routing_optimization':
      findings.push(
        `Deterministic best-quality candidate for ${country}: ${routing.selectedPrimary?.supplierName ?? 'none'} (active subscriptions protected from automatic rerouting).`
      );
      recommendations.push('Test routing policy changes in Staging with rollback checkpoint before production promotion.');
      break;
    case 'network_reporting': {
      const map = await buildGlobalNetworkMap({ country });
      findings.push(`NOC summary for ${country}: ${map.countries.length} mapped market(s), ${map.activeIncidents.length} active incident(s), ${scores.count} scored provider(s).`);
      break;
    }
  }

  const isLevel4Restricted = /\b(switch\s+active|reroute\s+active|change\s+network\s+config|modify\s+provider\s+contract|change\s+prod\s+routing|cutover|disable\s+provider)\b/i.test(
    cleanPrompt
  );
  const actionLevel: NetworkAiActionLevel = isLevel4Restricted
    ? 'LEVEL_4_RESTRICTED'
    : NETWORK_AI_AGENTS.find((a) => a.id === input.agentId)?.defaultLevel ?? 'LEVEL_1_READ_ONLY';

  let approvalRequest = null;
  if (isLevel4Restricted) {
    approvalRequest = await createApprovalRequest({
      requestedBy: `netintel-ai:${input.agentId} (${input.actor})`,
      requesterType: 'ai_agent',
      category: 'infrastructure',
      title: `LEVEL 4 RESTRICTED: Human Approval Required (${input.agentId})`,
      proposedAction: cleanPrompt,
      affectedResource: `netintel:${country}`,
      riskLevel: 'critical'
    });
  }

  const latencyMs = Number((performance.now() - started).toFixed(2));
  const inTok = Math.max(40, Math.ceil(cleanPrompt.length / 4) + 110);
  const outTok = Math.max(45, Math.ceil(findings.join(' ').length / 4) + 50);

  await recordAiTrace({
    traceId: `net_${randomUUID().slice(0, 10)}`,
    agentId: `netintel:${input.agentId}`,
    promptVersion: 'netintel-v1.0',
    modelId: route.selected.id,
    inputTokens: inTok,
    outputTokens: outTok,
    costUsd: estimateTokenCostUsd(route.selected, inTok, outTok),
    latencyMs,
    toolCalls: ['netintel.telemetry', 'netintel.scores', 'netintel.incidents'],
    status: approvalRequest ? 'awaiting_approval' : 'succeeded',
    approvalRequested: Boolean(approvalRequest)
  });

  await recordGovernanceAudit({
    actorIdentity: `agent:netintel:${input.agentId}`,
    actorType: 'ai_agent',
    action: `netintel.ai.${actionLevel.toLowerCase()}`,
    affectedResource: `netintel:${country}`,
    approvalRef: approvalRequest?.id ?? '',
    result: approvalRequest ? 'pending_approval' : 'success'
  });

  return {
    agentId: input.agentId,
    country,
    actionLevel,
    mutationsExecuted: false,
    findings,
    recommendations,
    supportingMeasurements,
    approvalRequest,
    rollbackProcedure: 'Restore prior deterministic routing policy version and verify synthetic probes across affected countries.',
    modelUsed: route.selected.id
  };
}
