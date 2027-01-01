import type { IncidentSeverity } from './incidentEngine';
import { evaluateOpsPermission, type OpsActionType, type OpsPermissionLevel } from './permissions';

/**
 * AI Infrastructure Operations Assistant (Next Level 03 — Section 3).
 *
 * Security boundaries:
 * - Reads ONLY approved, secret-scrubbed operational telemetry.
 * - Never receives production secrets, raw credentials, or customer PII.
 * - Never executes arbitrary shell commands or uncontrolled production changes.
 * - Every recommended action is explicitly tagged with its Permission Level (L1/L2/L3).
 */

const SECRET_PATTERNS = [
  /xox[baprs]-[A-Za-z0-9-]+/g,
  /xapp-[A-Za-z0-9-]+/g,
  /(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]+/g,
  /whsec_[A-Za-z0-9]+/g,
  /ghp_[A-Za-z0-9]{20,}/g,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
  /DATA_KEY\s*=\s*\S+/gi
];

/** Scrubs any accidental secret patterns before telemetry enters AI analysis or reports. */
export function sanitizeTelemetryText(input: string): string {
  let out = input;
  for (const pattern of SECRET_PATTERNS) {
    out = out.replace(pattern, '[REDACTED]');
  }
  return out.slice(0, 8000);
}

export interface AiOpsTelemetryInput {
  errorLogs?: string[];
  http5xxCount?: number;
  httpRequestsTotal?: number;
  httpAvgLatencyMs?: number;
  authFailures?: number;
  providerErrors?: number;
  webhookFailures?: number;
  paymentFailures?: number;
  deadLetterJobs?: number;
  diskUsedPct?: number;
  memoryUsedPct?: number;
  cpuLoadPct?: number;
  openCircuits?: string[];
}

export interface AiOpsAnomaly {
  id: string;
  category: 'availability' | 'latency' | 'security' | 'provider' | 'capacity' | 'queue' | 'payments';
  severity: IncidentSeverity;
  signal: string;
  probableCause: string;
  recommendedAction: OpsActionType;
  permissionLevel: OpsPermissionLevel;
  canAutoExecute: boolean;
  remediationSteps: string[];
}

export interface AiOpsAnalysisReport {
  analyzedAt: string;
  engine: 'telebey-deterministic-aiops-v1';
  secretsRedacted: boolean;
  overallSeverity: IncidentSeverity | 'HEALTHY';
  anomaliesDetected: number;
  anomalies: AiOpsAnomaly[];
  summary: string;
  guardrails: string[];
}

export function analyzeOperationalTelemetry(raw: AiOpsTelemetryInput): AiOpsAnalysisReport {
  const anomalies: AiOpsAnomaly[] = [];
  const rawLogs = (raw.errorLogs ?? []).join('\n');
  const cleanLogs = sanitizeTelemetryText(rawLogs);
  const secretsRedacted = cleanLogs !== rawLogs;

  const pushAnomaly = (
    id: string,
    category: AiOpsAnomaly['category'],
    severity: IncidentSeverity,
    signal: string,
    probableCause: string,
    recommendedAction: OpsActionType,
    remediationSteps: string[]
  ) => {
    const evalRes = evaluateOpsPermission(recommendedAction);
    anomalies.push({
      id,
      category,
      severity,
      signal,
      probableCause,
      recommendedAction,
      permissionLevel: evalRes.policy.level,
      canAutoExecute: evalRes.allowedAutonomously,
      remediationSteps
    });
  };

  // 1. 5xx Error rate anomaly
  const totalReqs = Math.max(1, raw.httpRequestsTotal ?? 0);
  const err5xx = raw.http5xxCount ?? 0;
  const errRatePct = (err5xx / totalReqs) * 100;
  if (err5xx >= 5 && errRatePct >= 2) {
    pushAnomaly(
      'anom_http_5xx_spike',
      'availability',
      errRatePct >= 10 ? 'P0' : 'P1',
      `HTTP 5xx error rate at ${errRatePct.toFixed(1)}% (${err5xx}/${totalReqs} requests).`,
      'Unhandled backend exception, upstream timeout, or degraded dependency connection.',
      'cache.clear_temp',
      [
        'Inspect correlated X-Request-Id stack traces in Loki/logs.',
        'Check upstream provider & database health probes.',
        'Clear temporary stale cache entries (Level 2) and verify error rate drops.'
      ]
    );
  }

  // 2. Latency anomaly
  if ((raw.httpAvgLatencyMs ?? 0) >= 800) {
    pushAnomaly(
      'anom_high_latency',
      'latency',
      (raw.httpAvgLatencyMs ?? 0) >= 2000 ? 'P1' : 'P2',
      `Average HTTP response latency elevated at ${raw.httpAvgLatencyMs}ms.`,
      'Slow upstream CMS/provider call, cache misses, or database lock contention.',
      'cache.clear_temp',
      [
        'Check Server-Timing headers and slow query logs.',
        'Verify fastCache / Valkey hit ratio and upstream timeouts.',
        'Consider read replica or PgBouncer scaling if sustained.'
      ]
    );
  }

  // 3. Telecom provider outages / open circuit breakers
  if ((raw.providerErrors ?? 0) >= 3 || (raw.openCircuits?.length ?? 0) > 0) {
    pushAnomaly(
      'anom_provider_outage',
      'provider',
      'P1',
      `Telecom provider errors (${raw.providerErrors ?? 0}) or open circuits (${(raw.openCircuits ?? []).join(', ') || 'none'}).`,
      'Wholesale telecom supplier API outage, timeout, or upstream rate limiting.',
      'provider.trip_circuit',
      [
        'Keep provider isolated behind circuit breaker and queue eligible non-financial operations (Level 2).',
        'Probe provider health endpoint before resuming traffic.',
        'Do NOT switch provider mid-transaction without validating compatibility & state (Level 3).'
      ]
    );
  }

  // 4. Dead-letter / failed background jobs
  if ((raw.deadLetterJobs ?? 0) > 0) {
    pushAnomaly(
      'anom_dead_letter_jobs',
      'queue',
      'P2',
      `${raw.deadLetterJobs} async job(s) in dead-letter queue.`,
      'Exhausted retries on provider callback, notification, or provisioning worker.',
      'queue.retry_safe_jobs',
      [
        'Inspect dead-letter job payloads and lastError messages.',
        'Retry eligible idempotent non-financial jobs (Level 2).',
        'Escalate any financial/payment job to human review (Level 3).'
      ]
    );
  }

  // 5. Disk pressure (Level 3 human approval for destructive cleanup/resize)
  if ((raw.diskUsedPct ?? 0) >= 85) {
    pushAnomaly(
      'anom_disk_pressure',
      'capacity',
      (raw.diskUsedPct ?? 0) >= 92 ? 'P0' : 'P1',
      `Disk utilization at ${raw.diskUsedPct}%.`,
      'Growing uploads, backup work files, or unrotated logs approaching storage ceiling.',
      'infrastructure.modify_prod',
      [
        'Verify off-host encrypted backup sync is healthy before pruning any local files.',
        'Request Level 3 human approval to expand volume or adjust retention policy.'
      ]
    );
  }

  // 6. Memory / CPU saturation
  if ((raw.memoryUsedPct ?? 0) >= 88 || (raw.cpuLoadPct ?? 0) >= 85) {
    pushAnomaly(
      'anom_compute_saturation',
      'capacity',
      'P1',
      `Compute pressure detected (CPU ${raw.cpuLoadPct ?? 0}%, RAM ${raw.memoryUsedPct ?? 0}%).`,
      'Traffic surge, memory leak, or undersized container resource limits.',
      'service.restart_stateless',
      [
        'Capture heap/CPU metrics from Prometheus before restarting.',
        'Trigger controlled stateless worker reload only if memory leak is confirmed (Level 2).',
        'Request Level 3 approval for horizontal scaling or container limit increases.'
      ]
    );
  }

  // 7. Auth / Security spike (NEVER auto-block customers on AI prediction alone!)
  if ((raw.authFailures ?? 0) >= 25 || (raw.webhookFailures ?? 0) >= 10) {
    pushAnomaly(
      'anom_security_burst',
      'security',
      'P1',
      `Security rejection burst (authFailures=${raw.authFailures ?? 0}, webhookFailures=${raw.webhookFailures ?? 0}).`,
      'Credential stuffing attempt, expired webhook secret, or malformed API client.',
      'firewall.policy_change',
      [
        'Verify source IPs and webhook signing secret rotation status in security logs.',
        'Do NOT auto-block legitimate customer traffic based on AI prediction alone.',
        'Request Level 3 human approval before changing firewall policies.'
      ]
    );
  }

  // 8. Payment failure signal (always Level 3)
  if ((raw.paymentFailures ?? 0) >= 3) {
    pushAnomaly(
      'anom_payment_failures',
      'payments',
      'P1',
      `${raw.paymentFailures} payment processing failures recorded.`,
      'Stripe API timeout, invalid test/live configuration, or webhook mismatch.',
      'payment.config_modify',
      [
        'Verify Stripe status page and webhook delivery logs.',
        'Never retry financial charges without Idempotency-Key.',
        'Escalate to FINANCE_ADMIN in Slack (#finance) for human approval.'
      ]
    );
  }

  // 9. Log pattern matching (sanitized logs)
  if (/SQLITE_BUSY|database is locked|too many connections|connection pool exhausted/i.test(cleanLogs)) {
    pushAnomaly(
      'anom_db_saturation',
      'availability',
      'P0',
      'Database lock or connection saturation signature detected in sanitized logs.',
      'Long-running write transaction or exhausted connection pool.',
      'database.restart',
      [
        'Inspect active queries and lock holders.',
        'Apply read-only diagnostics immediately.',
        'NEVER automatically restart primary database — request Level 3 human approval.'
      ]
    );
  }

  const order: Record<IncidentSeverity, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };
  anomalies.sort((a, b) => order[a.severity] - order[b.severity]);
  const overallSeverity: IncidentSeverity | 'HEALTHY' = anomalies[0]?.severity ?? 'HEALTHY';

  return {
    analyzedAt: new Date().toISOString(),
    engine: 'telebey-deterministic-aiops-v1',
    secretsRedacted,
    overallSeverity,
    anomaliesDetected: anomalies.length,
    anomalies,
    summary:
      anomalies.length === 0
        ? 'All inspected telemetry signals are within normal operating envelopes.'
        : `Detected ${anomalies.length} operational anomal${anomalies.length === 1 ? 'y' : 'ies'} (highest severity: ${overallSeverity}).`,
    guardrails: [
      'AI Ops only inspects secret-scrubbed telemetry (no credentials, no PII).',
      'No arbitrary shell execution or uncontrolled production writes.',
      'Level 3 actions (DB restart, DNS, firewall, payments, secrets) strictly require human approval.',
      'Never auto-block legitimate customer traffic based on unverified AI predictions.'
    ]
  };
}
