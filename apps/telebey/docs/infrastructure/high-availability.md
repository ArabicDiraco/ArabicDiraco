# High Availability & Redundancy Architecture

Telebey balances high availability with disciplined cloud spend—introducing redundancy where single points of failure directly impact revenue or subscriber connectivity.

## Availability Objectives

| Tier | Target Availability | RTO | RPO | Strategy |
| --- | --- | --- | --- | --- |
| Tier 1 (API Gateway, Core API, Checkout) | 99.9% (Phase 1) → 99.95% (Phase 2) | ≤ 15 min | ≤ 6 h (SQLite) / ≤ 5 min (PG16 WAL) | Multi-region AWS Singapore (`ap-southeast-1`) primary + Frankfurt (`eu-central-1`) DR standby |
| Tier 2 (Telecom Provider Integrations) | 99.9% | ≤ 5 min | 0 (idempotent queue) | Per-provider circuit breakers + persistent async queue + 5 switchable adapters |
| Tier 3 (Social Chatbot & Analytics) | 99.5% | ≤ 30 min | ≤ 24 h | Stateless container restart + webhook retry queue |

## Single-Point-of-Failure Analysis & Phased Redundancy

| Component | Current State | Redundancy Upgrade Trigger | Upgrade Path |
| --- | --- | --- | --- |
| API Gateway | Traefik v3 / Kong DB-less single node | > 250 RPS or SLA > 99.9% | 2 stateless gateway instances behind AWS ALB / Cloudflare Edge |
| Backend Core | Single Docker container + rolling deploy | > 65% sustained CPU | 2+ stateless `telebey-core` replicas behind Kong/ALB |
| Database | Encrypted SQLite + 6h verified off-host backup | Multi-node backend or > 100 writes/sec | Managed PostgreSQL 16 Multi-AZ + PgBouncer (schema in `infra/migrations/postgres/0001_telebey_domains.sql`) |
| Cache | In-process `fastCache` + Valkey container | Multi-replica core | Valkey primary + replica |
| Message Broker | SQLite `telebey_async_jobs` + DLQ | > 500 async jobs/sec | RabbitMQ quorum cluster (zero API contract change) |
| DNS & TLS | Cloudflare / Route53 DNS + ACME TLS | Active today | Health-checked failover DNS record to Frankfurt DR |

## Failover Procedure
1. Confirm primary region outage via external probe and `/api/v1/ops` (rule out transient single-provider failure).
2. Obtain **LEVEL_3_HUMAN_APPROVAL** before modifying production DNS or promoting DR database.
3. Restore latest verified encrypted backup from `telebey-<env>-encrypted-backups-dr` (`eu-central-1`) or promote PG16 replica.
4. Validate `GET /api/v1/health` and `GET /api/v1/ops`, then switch DNS with low TTL (`60s`).
