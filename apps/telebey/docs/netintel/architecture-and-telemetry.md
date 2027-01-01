# Telebey Global Network Intelligence & Normalized Telemetry Architecture

## 1. Existing Monitoring Reuse Assessment

Telebey already operates Prometheus (`/api/v1/metrics`), Grafana dashboards (`infra/grafana/`), Autonomous Control Center (`src/lib/server/ops/controlCenter.ts`), Telecom NOC (`src/lib/server/telecom/nocEngine.ts`), MVNO Registry (`mvnoEngine.ts`), and Roaming Zones (`roamingEngine.ts`). Next Level 14 extends these directly without replacing or duplicating existing metrics scrapers or provider adapters.

## 2. Network Intelligence Architecture

```mermaid
flowchart TD
    Probes["Synthetic Probes / Provider Webhooks / Infra Metrics / App Logs"] --> Scrub["Secret Scrubber + Dedup Engine"]
    Scrub --> Tel["Normalized Telemetry Store (telebey_net_telemetry / PG16 netintel)"]
    Tel --> Score["Auditable Provider Quality Scoring Engine"]
    Tel --> Pred["Predictive Monitor (Confirmed vs Anomaly vs Forecast vs AI Rec)"]
    MNO["MVNO Registry + Verified Roaming Zones"] --> Map["Interactive Global Network Map (/noc & /api/v1/netintel/map)"]
    Score --> Map
    Inc["10-Category Network Incident Engine"] --> Map
    Score --> AI["9-Agent AI Network Control (Levels 1–4 + APR-... Approval Gate)"]
    Inc --> AI
```

## 3. Normalized Telemetry Model & Provenance Honesty

Every stored sample (`POST /api/v1/netintel/telemetry`, PG16 `004_network_intelligence.sql`) records:
- `providerId`, `country`, `networkId`, `metricType`, `metricValue`, `timestamp`
- `dataSource`: `'directly_measured' | 'provider_reported' | 'estimated'`
- `measurementMethod`: `'synthetic_probe' | 'provider_api' | 'provider_webhook' | 'infra_metric' | 'app_log'`
- `confidence`: `'high' | 'medium' | 'low'`
- `collectionStatus`: `'ok' | 'partial' | 'stale'`
- `dedupKey` (`UNIQUE`) and `retentionDays` (`7–730`, default `90`)

## 4. Provider Rate-Limit & Event-Driven Ingestion Policy

- Prefer provider webhooks and passive API latency instrumentation over high-frequency active polling so upstream carrier rate limits and commercial terms are strictly respected.
- All telemetry fields pass `scrubNetworkSecrets()` prior to persistence.
