# Monitoring, Telemetry & Observability

Telebey combines Prometheus metrics, Grafana dashboards, Loki structured logs, OpenTelemetry correlation IDs (`X-Request-Id`), and the built-in `/api/v1/ops` Control Center.

## Telemetry Endpoints & Dashboards

| Asset | Location | Purpose |
| --- | --- | --- |
| Prometheus Metrics | `GET /api/v1/metrics` | Bearer-protected Prometheus 0.0.4 exposition (`METRICS_SCRAPE_TOKEN`) |
| Alert Rules | `infra/prometheus/alerts.yml` | Alerts on 5xx spikes, p95 latency, auth failures, provider/payment/webhook errors, instance down |
| Core Overview Dashboard | `infra/grafana/dashboards/telebey-overview.json` | HTTP traffic, errors, memory, auth/provider/payment telemetry |
| Autonomous Ops Dashboard | `infra/grafana/dashboards/telebey-autonomous-ops.json` | Availability %, latency, provider error window, security anomaly signals, capacity memory trends |
| Live Control Center API | `GET /api/v1/ops` | Uniform health scores (0–100) for all 12 infrastructure components |

## Key SLI / SLO Metrics
- **Availability SLI:** `1 - (5xx / total_requests)` ≥ 99.9%
- **Latency SLI:** Average `/api/v1/*` duration < 250 ms (cached public routes < 50 ms)
- **Provider Resilience SLI:** Circuit state `CLOSED`, `providerErrors` near 0, DLQ depth = 0
- **Security Integrity SLI:** Tamper-evident security log chain intact (`brokenLogEntries === 0`)
