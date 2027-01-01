import { allCircuitStatuses, circuitStatus } from '../core/resilience';
import { asyncQueueSummary } from '../core/jobQueue';
import { webhookEngineSummary } from '../core/webhookEngine';
import { activeTelecomProvider, providersOverview } from '../providers/engine';
import { telemetrySnapshot } from '../telemetry';

/**
 * Telecom Provider Resilience Monitor (Next Level 03 — Section 9).
 * Computes independent health scores per provider, tracks circuit state & queue depth,
 * and enforces strict compatibility + transaction-state guards before any failover.
 */

export interface ProviderResilienceEntry {
  id: string;
  name: string;
  active: boolean;
  configured: boolean;
  mode: string;
  healthScore: number;
  status: 'healthy' | 'degraded' | 'down' | 'standby';
  circuitState: string;
  consecutiveFailures: number;
  latencyMs: number | null;
  webhookQueued: number;
  capabilitiesCount: number;
}

export interface FailoverSafetyEvaluation {
  allowed: boolean;
  reason: string;
  requiresHumanApproval: boolean;
}

/**
 * Never switch providers during an active customer transaction without validating
 * compatibility and transaction state (Section 9 & Level 3 permission rule).
 */
export function evaluateProviderFailover(input: {
  fromProvider: string;
  toProvider: string;
  hasActiveCustomerTransaction: boolean;
  capabilitiesCompatible: boolean;
  transactionState: 'idle' | 'pending_payment' | 'provisioning_in_flight' | 'completed';
}): FailoverSafetyEvaluation {
  if (input.fromProvider === input.toProvider) {
    return { allowed: false, reason: 'Target provider matches current provider.', requiresHumanApproval: false };
  }
  if (input.hasActiveCustomerTransaction || input.transactionState === 'provisioning_in_flight' || input.transactionState === 'pending_payment') {
    return {
      allowed: false,
      reason: `Refused: cannot switch provider (${input.fromProvider} -> ${input.toProvider}) while customer transaction is "${input.transactionState}". Queue or reconcile first.`,
      requiresHumanApproval: true
    };
  }
  if (!input.capabilitiesCompatible) {
    return {
      allowed: false,
      reason: `Refused: target provider "${input.toProvider}" is not capability-compatible with "${input.fromProvider}" for this product.`,
      requiresHumanApproval: true
    };
  }
  return {
    allowed: false,
    reason: 'Target provider is compatible and no transaction is in flight, but switching production telecom routing still requires LEVEL_3_HUMAN_APPROVAL.',
    requiresHumanApproval: true
  };
}

export async function providerResilienceSnapshot(runHealthProbe = false) {
  const overview = providersOverview();
  const active = activeTelecomProvider();
  const probe = runHealthProbe && active ? await active.healthCheck() : null;
  const [queue, webhooks] = await Promise.all([asyncQueueSummary(), webhookEngineSummary()]);
  const telemetry = telemetrySnapshot();

  const entries: ProviderResilienceEntry[] = overview.catalog.map((item) => {
    const isActive = overview.activeProvider?.id === item.id;
    const circuit = circuitStatus(`provider:${item.id}`);
    const whCount = webhooks.recent.filter((w) => w.source === item.id).length;

    let healthScore = item.configured ? 95 : 80;
    let status: ProviderResilienceEntry['status'] = isActive ? 'healthy' : 'standby';

    if (circuit.state === 'OPEN') {
      healthScore = 15;
      status = 'down';
    } else if (circuit.state === 'HALF_OPEN' || circuit.failures > 0) {
      healthScore = Math.max(40, 85 - circuit.failures * 15);
      status = 'degraded';
    }

    if (isActive && probe) {
      if (!probe.healthy) {
        healthScore = Math.min(healthScore, 20);
        status = 'down';
      } else {
        healthScore = Math.max(healthScore, 98);
      }
    }

    return {
      id: item.id,
      name: item.label,
      active: isActive,
      configured: item.configured,
      mode: item.mode,
      healthScore,
      status,
      circuitState: circuit.state,
      consecutiveFailures: circuit.failures,
      latencyMs: isActive && probe ? probe.latencyMs : null,
      webhookQueued: whCount,
      capabilitiesCount: isActive && overview.activeProvider ? Object.values(overview.activeProvider.capabilities).filter(Boolean).length : 0
    };
  });

  // Include active mock provider when SUPPLIER=mock
  if (active && active.id === 'mock') {
    const circuit = circuitStatus('provider:mock');
    entries.unshift({
      id: 'mock',
      name: active.name,
      active: true,
      configured: true,
      mode: 'sandbox-mock',
      healthScore: circuit.state === 'OPEN' ? 15 : probe && !probe.healthy ? 20 : 100,
      status: circuit.state === 'OPEN' ? 'down' : 'healthy',
      circuitState: circuit.state,
      consecutiveFailures: circuit.failures,
      latencyMs: probe?.latencyMs ?? null,
      webhookQueued: webhooks.recent.filter((w) => w.source === 'mock').length,
      capabilitiesCount: Object.values(active.capabilities).filter(Boolean).length
    });
  }

  return {
    checkedAt: new Date().toISOString(),
    activeProviderId: active?.id ?? 'manual',
    providerErrorsTotal: telemetry.providerErrors,
    asyncQueuePending: queue.counts.pending ?? 0,
    deadLetterCount: queue.counts.dead_letter ?? 0,
    spnGate: overview.spn,
    circuits: allCircuitStatuses(),
    providers: entries
  };
}
