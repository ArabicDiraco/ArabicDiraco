import { asyncQueueSummary } from '../core/jobQueue';
import { webhookEngineSummary } from '../core/webhookEngine';
import { opsIncidentSummary } from '../ops/incidentEngine';
import { providerResilienceSnapshot } from '../ops/providerResilience';
import { getPlatformStats, listOrders, listSims } from '../telebeyStore';
import { listMnoOperators, mvnoCoreGovernanceStatus } from './mvnoEngine';
import { listRoamingZones } from './roamingEngine';
import { listSimLifecycles } from './simLifecycle';
import { listUsageEvents } from './usageEngine';

/**
 * Telecom Network Operations Center (NOC) Engine (Next Level 06 — Section 9).
 * Aggregates operator availability, provider status, SIM/eSIM provisioning stats,
 * usage synchronization health, failed transactions, and service incidents.
 */

export async function telecomNocSnapshot(probeProvider = false) {
  const [operators, providers, lifecycles, sims, orders, usageEvents, roamingZones, queue, webhooks, incidents, stats] = await Promise.all([
    listMnoOperators(),
    providerResilienceSnapshot(probeProvider),
    listSimLifecycles(100),
    listSims(),
    listOrders(),
    listUsageEvents({ limit: 50 }),
    listRoamingZones(),
    asyncQueueSummary(),
    webhookEngineSummary(),
    opsIncidentSummary(),
    getPlatformStats()
  ]);

  const simStatusCounts: Record<string, number> = {};
  for (const s of sims) simStatusCounts[s.status] = (simStatusCounts[s.status] ?? 0) + 1;

  const lifecycleByKind: Record<string, Record<string, number>> = { physical: {}, esim: {} };
  for (const l of lifecycles) {
    lifecycleByKind[l.simKind][l.state] = (lifecycleByKind[l.simKind][l.state] ?? 0) + 1;
  }

  const failedTransactions = orders.filter((o) => o.status === 'cancelled').length;
  const operationalOperators = operators.filter((o) => o.status === 'operational').length;

  const nocStatus: 'operational' | 'degraded' | 'incident' =
    incidents.activeBySeverity.P0 > 0
      ? 'incident'
      : incidents.activeBySeverity.P1 > 0 || providers.providers.some((p) => p.active && p.status !== 'healthy')
        ? 'degraded'
        : 'operational';

  return {
    generatedAt: new Date().toISOString(),
    nocStatus,
    governance: mvnoCoreGovernanceStatus(),
    networkAvailability: {
      totalConfiguredOperators: operators.length,
      operationalOperators,
      countriesCovered: [...new Set(operators.map((o) => o.countryCode))],
      operators
    },
    providerConnectivity: providers,
    simAndEsimOperations: {
      legacySimCounts: simStatusCounts,
      lifecycleTracking: lifecycleByKind,
      activeSims: stats.simsActive,
      totalSims: stats.simsTotal
    },
    usageSynchronization: {
      recentUsageEventsCount: usageEvents.length,
      roamingUsageEvents: usageEvents.filter((u) => u.isRoaming).length,
      deduplicationProtected: true,
      lastUsageIngestedAt: usageEvents[0]?.ingestedAt ?? null
    },
    roamingOperations: {
      configuredZones: roamingZones.length,
      directBilateralClaimed: roamingZones.some((z) => z.agreementType !== 'wholesale_esim_roaming')
    },
    transactionsAndQueues: {
      totalOrders: stats.ordersTotal,
      cancelledOrFailedTransactions: failedTransactions,
      asyncQueue: queue.counts,
      webhooks: webhooks.byStatus
    },
    serviceIncidents: {
      activeTotal: incidents.activeTotal,
      activeBySeverity: incidents.activeBySeverity
    }
  };
}
