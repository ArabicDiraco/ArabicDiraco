# Telebey DevOps, Infrastructure & Observability

## 1. Infrastructure Stack (`apps/telebey/infra/`)

| Component | File | Role |
| --- | --- | --- |
| Full Stack Compose | `infra/docker-compose.stack.yml` | Traefik v3 TLS edge, `telebey-core`, `telebey-social`, Valkey (Redis-compatible cache), Prometheus, Grafana, Loki |
| Kong Gateway | `infra/kong/kong.yml` | DB-less declarative API Gateway with correlation IDs, rate limits, CORS, Prometheus plugin, and admin/metrics IP ACLs |
| Prometheus Config | `infra/prometheus/prometheus.yml` | Scrapes `/api/v1/metrics` using `METRICS_SCRAPE_TOKEN` |
| Alert Rules | `infra/prometheus/alerts.yml` | Alerts on high 5xx rate, elevated p95 latency, auth failure spikes, provider errors, payment failures, webhook failures, and instance downtime |
| Grafana Dashboard | `infra/grafana/dashboards/telebey-overview.json` | Pre-built panels for API availability, latency, error rates, auth/provider/payment/webhook failures, and Node.js RSS/heap memory |
| CI/CD Pipeline | `infra/ci/telebey-ci.yml` | `svelte-check`, production build, full automated test suite, secret scan, and Trivy container/dependency vulnerability scan |

## 2. Technology Evaluation Summary

- **API Gateway (Kong DB-less vs Traefik v3):** Both are supported. Traefik v3 excels at automatic Let's Encrypt ACME TLS on single/small Docker hosts; Kong DB-less (`infra/kong/kong.yml`) adds enterprise API key management, granular per-route rate limiting, IP allowlists, and native Prometheus metrics without a separate Cassandra/Postgres database.
- **Caching (Valkey / Redis):** Valkey 8 (BSD-3-Clause) is used in `docker-compose.stack.yml` alongside in-process SWR `fastCache.ts` for sub-50ms SSR/API responses.
- **Observability (Prometheus + Grafana + Loki + OpenTelemetry):**
  - Metrics: `/api/v1/metrics` (Prometheus text exposition format, bearer-token protected).
  - Dashboards: Import `infra/grafana/dashboards/telebey-overview.json` into Grafana.
  - Logs: Structured JSON logs carrying `requestId` shipped to Loki (zero secrets, tokens, or payment numbers logged).

## 3. Environment Separation

| Environment | Purpose | Payments | Telecom Provider |
| --- | --- | --- | --- |
| `development` | Local engineering | Stripe Test Mode only | `SUPPLIER=mock` or Firsty Sandbox |
| `staging` | Pre-release validation | Stripe Test Mode only | Sandbox provider + mock webhooks |
| `production` | Live customers (requires approval) | Live Stripe keys via env/Vault | Approved production provider |

Never connect test payment systems to live customer transactions, and never copy live customer data into development environments.
