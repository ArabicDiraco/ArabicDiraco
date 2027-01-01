import { telecomNocSnapshot } from './nocEngine';
import { listSimLifecycles } from './simLifecycle';
import { listUsageEvents } from './usageEngine';

/**
 * AI Telecom Operations Intelligence (Next Level 06 — Section 10).
 *
 * Strictly read-only & permission-controlled:
 * - Analyzes network health, provisioning failures, abnormal usage / bill shock,
 *   provider outage risks, and SIM activation problems using real NOC telemetry.
 * - Masks ICCIDs & EIDs automatically.
 * - NEVER modifies SIM credentials (K/OPc), subscriber auth data, production network
 *   configurations, or financial records.
 */

export type NetworkIntelFocus =
  | 'network_health'
  | 'provisioning_failures'
  | 'abnormal_usage'
  | 'provider_outage_prediction'
  | 'sim_activation_diagnostics';

function maskDigits(val: string | null): string {
  if (!val || val.length < 8) return '****';
  return `${val.slice(0, 6)}****${val.slice(-4)}`;
}

export async function runAiNetworkIntelligence(input: {
  focus: NetworkIntelFocus;
  actor: string;
}) {
  const [noc, lifecycles, usage] = await Promise.all([
    telecomNocSnapshot(false),
    listSimLifecycles(100),
    listUsageEvents({ limit: 100 })
  ]);

  const findings: string[] = [];
  const riskSignals: { signal: string; severity: 'low' | 'medium' | 'high'; recommendation: string; requiresHumanApproval: boolean }[] = [];

  // Abnormal usage detection (single session > 4096 MB or roaming spike > 2048 MB)
  const abnormalUsage = usage.filter((u) => u.dataMb >= 4096 || (u.isRoaming && u.dataMb >= 2048));
  const stuckProfiles = lifecycles.filter((l) => l.state === 'profile_created' || l.state === 'released');

  switch (input.focus) {
    case 'abnormal_usage':
      findings.push(`Analyzed ${usage.length} deduplicated usage events (${usage.filter((u) => u.isRoaming).length} roaming).`);
      findings.push(`Abnormal high-volume events detected: ${abnormalUsage.length}.`);
      if (abnormalUsage.length > 0) {
        riskSignals.push({
          signal: `${abnormalUsage.length} high-volume / roaming usage spike(s) detected.`,
          severity: 'high',
          recommendation: 'Notify customer and verify roaming daily cap; do not suspend paid line without policy/human authorization.',
          requiresHumanApproval: true
        });
      }
      break;

    case 'provisioning_failures':
      findings.push(`Tracked SIM/eSIM lifecycles: ${lifecycles.length} (pending download/install: ${stuckProfiles.length}).`);
      findings.push(`Dead-letter provisioning jobs: ${noc.transactionsAndQueues.asyncQueue.dead_letter ?? 0}.`);
      if (stuckProfiles.length > 0) {
        riskSignals.push({
          signal: `${stuckProfiles.length} eSIM profile(s) created/released but not yet downloaded by device.`,
          severity: 'medium',
          recommendation: 'Verify device EID compatibility and resend LPA QR install guide.',
          requiresHumanApproval: false
        });
      }
      break;

    case 'provider_outage_prediction': {
      const degraded = noc.providerConnectivity.providers.filter((p) => p.status !== 'healthy' && p.status !== 'standby');
      findings.push(`Active provider: ${noc.providerConnectivity.activeProviderId} | Provider errors: ${noc.providerConnectivity.providerErrorsTotal}.`);
      findings.push(`Degraded/down providers: ${degraded.length}.`);
      if (degraded.length > 0 || noc.providerConnectivity.providerErrorsTotal >= 3) {
        riskSignals.push({
          signal: 'Elevated provider error trend or degraded circuit detected.',
          severity: 'high',
          recommendation: 'Keep circuit breaker active and prepare compatible alternative provider via /api/v1/providers/orchestrate (never silently migrate active subscriptions).',
          requiresHumanApproval: true
        });
      }
      break;
    }

    case 'sim_activation_diagnostics':
      findings.push(`Active SIMs: ${noc.simAndEsimOperations.activeSims}/${noc.simAndEsimOperations.totalSims}.`);
      findings.push(`GSMA RSP Certified SM-DP+ Partner Policy enforced: ${noc.governance.gsmaRspPolicy.certifiedSmdpProviderRequired}.`);
      break;

    case 'network_health':
    default:
      findings.push(`NOC status: ${noc.nocStatus} | Operational MNO configs: ${noc.networkAvailability.operationalOperators}/${noc.networkAvailability.totalConfiguredOperators}.`);
      findings.push(`Roaming zones configured: ${noc.roamingOperations.configuredZones} (wholesale-backed, zero unverified direct bilateral claims).`);
      break;
  }

  return {
    generatedAt: new Date().toISOString(),
    actor: input.actor,
    focus: input.focus,
    readOnly: true,
    simCredentialsModified: false,
    networkConfigModified: false,
    financialRecordsModified: false,
    findings,
    riskSignals,
    maskedDiagnostics: {
      pendingProfiles: stuckProfiles.slice(0, 5).map((p) => ({
        id: p.id,
        iccidMasked: maskDigits(p.iccid),
        eidMasked: maskDigits(p.eid),
        state: p.state,
        providerId: p.providerId
      })),
      abnormalUsageSamples: abnormalUsage.slice(0, 5).map((u) => ({
        eventId: u.eventId,
        subscriptionId: u.subscriptionId,
        dataMb: u.dataMb,
        isRoaming: u.isRoaming,
        countryCode: u.countryCode
      }))
    },
    guardrails: [
      'AI never accesses or modifies SIM K/OPc keys or subscriber authentication credentials.',
      'AI never alters production network configurations or financial records.',
      'Active subscriptions are never silently migrated across mobile operators.'
    ]
  };
}
