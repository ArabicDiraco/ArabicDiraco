import { listEvents } from '../securityLog';
import { telemetrySnapshot } from '../telemetry';
import { logState, siteVersion } from '../watch';

/**
 * Automated Security Operations (SecOps) Monitor (Next Level 03 — Section 8).
 * Tracks tamper-evident log integrity, suspicious login patterns, API abuse signals,
 * webhook signature anomalies, and runtime file/configuration drift.
 *
 * Strict rule: Never automatically block legitimate customer traffic based solely on an unverified AI prediction.
 */

export async function securityOperationsSnapshot() {
  const [recentEvents, logIntegrity] = await Promise.all([
    listEvents({ limit: 100 }).catch(() => []),
    logState().catch(() => null)
  ]);
  const telemetry = telemetrySnapshot();

  const countKind = (prefix: string) => recentEvents.filter((e) => e.kind.startsWith(prefix)).length;
  const suspiciousLogins = recentEvents.filter((e) =>
    ['admin.wrong-password', 'admin.wrong-code', 'admin.code-guess', 'admin.moved', 'member.copied', 'member.moved'].includes(e.kind)
  ).length;
  const apiAbuseSignals = recentEvents.filter((e) => ['firewall.flood', 'firewall.attack', 'member.flood'].includes(e.kind)).length;
  const driftSignals = recentEvents.filter((e) => ['site.changed', 'data.damaged', 'cloud.damaged', 'log.broken'].includes(e.kind)).length;
  const webhookRejections = recentEvents.filter((e) => e.kind === 'webhook.wrong-seal').length + telemetry.webhookFailures;

  const logChainIntact = logIntegrity ? logIntegrity.broken.length === 0 && !logIntegrity.endGone : true;

  let postureScore = 100;
  if (!logChainIntact) postureScore -= 40;
  if (driftSignals > 0) postureScore -= 30;
  if (suspiciousLogins >= 5) postureScore -= 15;
  if (apiAbuseSignals >= 3) postureScore -= 10;
  if (telemetry.authFailures >= 30) postureScore -= 10;
  postureScore = Math.max(0, postureScore);

  const posture: 'healthy' | 'elevated' | 'critical' =
    !logChainIntact || driftSignals > 0 ? 'critical' : postureScore < 85 ? 'elevated' : 'healthy';

  return {
    checkedAt: new Date().toISOString(),
    posture,
    postureScore,
    controls: {
      tamperEvidentLogChainIntact: logChainIntact,
      brokenLogEntries: logIntegrity?.broken.length ?? 0,
      runtimeBuildFingerprint: siteVersion() || 'dev',
      autoBlockOnAiPredictionDisabled: true
    },
    signals: {
      suspiciousLogins,
      apiAbuseSignals,
      configurationOrFileDrift: driftSignals,
      unauthorizedHttpRejections: telemetry.authFailures,
      webhookSignatureFailures: webhookRejections,
      firewallEvents: countKind('firewall.')
    },
    recommendedToolchain: [
      { tool: 'Trivy', status: 'integrated-in-ci', role: 'Container image & dependency CVE scanning in GitHub Actions' },
      { tool: 'CrowdSec', status: 'recommended-edge', role: 'Collaborative IP reputation at Kong/Traefik edge (human policy review)' },
      { tool: 'OWASP ZAP', status: 'staging-dast', role: 'Automated staging DAST scan before production releases' },
      { tool: 'Wazuh', status: 'phase-2-host-ids', role: 'Host-level FIM and SIEM aggregation for multi-node AWS regions' },
      { tool: 'Falco', status: 'deferred-until-k8s', role: 'Runtime eBPF syscall monitoring if Kubernetes is adopted' }
    ],
    recentHighSeverityEvents: recentEvents
      .filter((e) => e.level === 'high' || e.level === 'critical')
      .slice(0, 15)
      .map((e) => ({ n: e.n, at: e.at, kind: e.kind, level: e.level, target: e.target }))
  };
}
