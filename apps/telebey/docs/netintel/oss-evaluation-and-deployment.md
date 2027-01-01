# Open-Source Telemetry Evaluation & Staged Deployment Plan (Next Level 14)

## 1. GitHub Open-Source Evaluation Matrix

| Project | Repository | License | Classification | Telebey Decision |
|---|---|---|---|---|
| **Prometheus** | `prometheus/prometheus` | Apache-2.0 | **A — Already Integrated** | Reused directly (`apps/telebey/infra/prometheus/`, `/api/v1/metrics`). |
| **Grafana** | `grafana/grafana` | AGPL-3.0 (OSS) | **A — Internal NOC Dashboards** | Reused strictly for internal Telebey SRE/NOC visualization (`infra/grafana/`), never embedded in external commercial SaaS. |
| **OpenTelemetry Collector** | `open-telemetry/opentelemetry-collector` | Apache-2.0 | **A — Ready for Integration** | Approved as unified OTLP pipeline exporting traces/metrics from Telebey Node & provider connectors. |
| **VictoriaMetrics** | `VictoriaMetrics/VictoriaMetrics` | Apache-2.0 (OSS core) / Commercial EE | **A — Scale-Out TSDB** | Recommended drop-in Prometheus long-term remote-write storage once telemetry exceeds single-node Prometheus retention. |
| **ClickHouse** | `ClickHouse/ClickHouse` | Apache-2.0 | **A — Scale-Out Telemetry Analytics** | Recommended columnar warehouse for high-volume CDRs, synthetic probes, and historical anomaly queries (`004_network_intelligence.sql` maps cleanly to MergeTree). |
| **Apache Kafka** | `apache/kafka` | Apache-2.0 | **B — Scale-Out Event Bus** | Adopt when telemetry ingestion exceeds 10k events/sec; current RabbitMQ/SQLite async queue suffices for initial launch. |
| **Apache Flink** | `apache/flink` | Apache-2.0 | **B — Future Stream Correlation** | Adopt alongside Kafka for sub-second windowed anomaly correlation across multi-region POPs. |
| **NetBox** | `netbox-community/netbox` | Apache-2.0 | **A — Optional Physical/Core SSOT** | Recommended when Telebey deploys owned physical infrastructure, MNO interconnects, or dedicated BGP/IPAM circuits. |
| **Zabbix** | `zabbix/zabbix` | AGPL-3.0 (v7+) | **D — Not Adopted** | Overlaps with Prometheus + OpenTelemetry + Telebey's native NOC; avoid running two redundant monitoring stacks. |

## 2. Staged Deployment & Rollback Plan

1. Run `pnpm -C apps/telebey check && pnpm -C apps/telebey build` and all 17 automated test suites (`tests/next-level-14.test.mjs` through `tests/plans.test.mjs`).
2. Apply additive PostgreSQL 16 migration `infra/migrations/postgres/004_network_intelligence.sql` in Staging.
3. Validate telemetry ingestion deduplication, secret scrubbing, quality scoring honesty, Level 4 AI approval gating, and `/en/noc` RBAC.
4. Rollback: Revert application image; additive `netintel` tables leave all retail, enterprise, and marketplace systems completely unaffected.
