/**
 * Prometheus-compatible telemetry collector for Telebey Core.
 * Tracks HTTP request counts, durations, 5xx errors, auth failures,
 * provider failures, payment failures, webhook failures, and process resources.
 */

const startedAt = Date.now();

const httpRequests = new Map<string, number>();
let httpDurationMsSum = 0;
let httpDurationCount = 0;
let httpErrors5xx = 0;
let authFailures = 0;
let providerErrors = 0;
let paymentFailures = 0;
let webhookFailures = 0;

function esc(label: string): string {
  return label.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ');
}

export function recordHttpRequest(method: string, routeId: string, status: number, durationMs: number): void {
  const statusClass = `${Math.floor(status / 100)}xx`;
  const normalizedRoute = routeId || 'unmatched';
  const key = `${method.toUpperCase()}|${normalizedRoute}|${statusClass}`;
  if (httpRequests.size < 2000 || httpRequests.has(key)) {
    httpRequests.set(key, (httpRequests.get(key) ?? 0) + 1);
  }
  httpDurationMsSum += Math.max(0, durationMs);
  httpDurationCount += 1;
  if (status >= 500) httpErrors5xx += 1;
  if (status === 401 || status === 403) authFailures += 1;
}

export function recordAuthFailure(): void {
  authFailures += 1;
}

export function recordProviderError(): void {
  providerErrors += 1;
}

export function recordPaymentFailure(): void {
  paymentFailures += 1;
}

export function recordWebhookFailure(): void {
  webhookFailures += 1;
}

export function telemetrySnapshot() {
  return {
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    httpRequestsTotal: httpDurationCount,
    httpAvgDurationMs: httpDurationCount > 0 ? Number((httpDurationMsSum / httpDurationCount).toFixed(2)) : 0,
    httpErrors5xx,
    authFailures,
    providerErrors,
    paymentFailures,
    webhookFailures,
    memoryRssBytes: process.memoryUsage().rss,
    memoryHeapUsedBytes: process.memoryUsage().heapUsed
  };
}

/** Renders standard Prometheus 0.0.4 text format for scraping by Prometheus / Grafana. */
export function renderPrometheusMetrics(): string {
  const mem = process.memoryUsage();
  const uptime = (Date.now() - startedAt) / 1000;
  const lines: string[] = [
    '# HELP telebey_process_uptime_seconds Telebey Core process uptime in seconds.',
    '# TYPE telebey_process_uptime_seconds gauge',
    `telebey_process_uptime_seconds ${uptime.toFixed(2)}`,
    '# HELP telebey_process_memory_rss_bytes Resident set size in bytes.',
    '# TYPE telebey_process_memory_rss_bytes gauge',
    `telebey_process_memory_rss_bytes ${mem.rss}`,
    '# HELP telebey_process_memory_heap_used_bytes V8 heap used in bytes.',
    '# TYPE telebey_process_memory_heap_used_bytes gauge',
    `telebey_process_memory_heap_used_bytes ${mem.heapUsed}`,
    '# HELP telebey_http_request_duration_ms_sum Total HTTP request duration in milliseconds.',
    '# TYPE telebey_http_request_duration_ms_sum counter',
    `telebey_http_request_duration_ms_sum ${httpDurationMsSum.toFixed(2)}`,
    '# HELP telebey_http_request_duration_ms_count Total HTTP requests measured.',
    '# TYPE telebey_http_request_duration_ms_count counter',
    `telebey_http_request_duration_ms_count ${httpDurationCount}`,
    '# HELP telebey_http_errors_5xx_total Total HTTP 5xx server errors.',
    '# TYPE telebey_http_errors_5xx_total counter',
    `telebey_http_errors_5xx_total ${httpErrors5xx}`,
    '# HELP telebey_auth_failures_total Total HTTP 401/403 authentication and authorization rejections.',
    '# TYPE telebey_auth_failures_total counter',
    `telebey_auth_failures_total ${authFailures}`,
    '# HELP telebey_provider_errors_total Total telecom provider integration errors.',
    '# TYPE telebey_provider_errors_total counter',
    `telebey_provider_errors_total ${providerErrors}`,
    '# HELP telebey_payment_failures_total Total Stripe payment failures.',
    '# TYPE telebey_payment_failures_total counter',
    `telebey_payment_failures_total ${paymentFailures}`,
    '# HELP telebey_webhook_failures_total Total inbound webhook signature or processing failures.',
    '# TYPE telebey_webhook_failures_total counter',
    `telebey_webhook_failures_total ${webhookFailures}`,
    '# HELP telebey_http_requests_total Total HTTP requests by method, route, and status class.',
    '# TYPE telebey_http_requests_total counter'
  ];

  for (const [key, count] of httpRequests.entries()) {
    const [method, route, statusClass] = key.split('|');
    lines.push(
      `telebey_http_requests_total{method="${esc(method)}",route="${esc(route)}",status_class="${esc(statusClass)}"} ${count}`
    );
  }

  return `${lines.join('\n')}\n`;
}
