# Telebey — Backend Infrastructure, API & Security Modernization Blueprint

> **Audit Scope:** `apps/telebey` (SvelteKit Node Core, ApiGate, eSIM/SIM/HomeNet/Cloud/Slack), `apps/telebey-social` (Official Social Chatbot), `apps/admin` (Diraco Admin Console), `src/ArabicDiraco.Api` (.NET Identity/CMS), `packages/geo-guard`, `packages/telebey-cloud-sdk`, and `TelebeyISP/Telebey` iOS app integration.

---

## 1. Phase 1 — Current Infrastructure Audit

### Inventory of Current Systems
| Layer | Current Implementation | Strengths | Identified Technical Debt & Gaps |
| --- | --- | --- | --- |
| **Web & API Core** | `apps/telebey` (SvelteKit 2 + `@sveltejs/adapter-node`, 108 API routes under `/api/telebey/*`, `/api/payments/*`, `/api/slack/*`, `/api/supplier/*`) | Fast SSR, strict JSON shape allowlist (`shapes.ts`), in-app firewall (`firewall.ts`), auto shut-out (`shutOut.ts`) | Unversioned `/api/telebey/*` routes, inconsistent JSON shapes, no OpenAPI 3.1 spec, no `X-Request-Id` tracing |
| **Authentication** | Customer: AUTHENTIC OIDC + rotating 10-min cookies (`sessions.ts`). Admin: 3-factor (`ADMIN_LINK_SECRET` + `.NET API` RBAC + WebAuthn/TOTP `adminDoor.ts`) | Strong theft detection (`copied`/`moved`), MFA + 10-min step-up freshness (`FRESH`) | Mobile iOS/Android lack unified `/api/v1/me` + push device registration (`apns`/`fcm`) contract |
| **Database** | Encrypted local SQLite (`@libsql/client`, `vault.ts` keyring, `age`+`tar` backups, 16 MB RAM cache, 11 hot indexes) | Zero-ops encrypted single-file DB, tested restore (`backup.test.mjs`) | Single-writer vertical ceiling; needs non-destructive PostgreSQL + PgBouncer migration path before high concurrency |
| **Telecom Providers** | Modular `Supplier` interface (`firsty`, `miragetel`, `telnyx`, `zetexa`, `sudarva`, `http`), background sync (`sync.ts`), webhook endpoint | Clean provider decoupling, Dubai SPN `TELEBEY` verification gate | Needs explicit SSRF validation on outbound URLs, structured retry metrics, and circuit-breaker telemetry |
| **Social & Slack** | `apps/telebey-social` (11 official social webhooks, SQLite queue, Slack approvals) + 8-bot Socket Mode in `apps/telebey` | Zero scraping, strict bot-to-channel isolation, human finance guardrails | Needs unified Prometheus metrics & Traefik gateway routing |
| **Observability** | Internal `watch.ts`, `incidents.ts`, `securityLog.ts`, `Server-Timing` | Built-in incident tracking & Slack dev/security alarms | No Prometheus `/api/v1/metrics` scrape endpoint, no Grafana dashboards, no Alertmanager rules, no Loki log shipping |
| **CI/CD & Infra** | Dockerfiles in `apps/telebey`, `apps/telebey-social`, `apps/admin`; Caddyfile in `telebey-social` | Non-root containers, health checks, precompressed builds | No unified Traefik TLS gateway stack, no automated `pnpm audit` + Trivy CI pipeline, no blue/green rollback runbook |

---

## 2. Security Audit Report (OWASP Top 10 & OWASP API Security Top 10)

| OWASP Control | Current Status | Findings & Hardening Actions |
| --- | --- | --- |
| **API1: Broken Object Level Auth (BOLA)** | Good (`OWNED()` checks in `telebeyStore.ts`, `homenet.ts`, `business.ts`) | Keep mandatory `user_id` ownership checks in all new `/api/v1/*` routes |
| **API2: Broken Authentication** | Strong (rotating cookies + 3-factor Admin MFA) | Add brute-force/auth-failure Prometheus counters + strict mobile Bearer validation |
| **API3: Broken Object Property Level Auth** | Strong (`shapes.ts` strict field whitelist on `/api/telebey/*`) | Enforce strict allowlist validation on all `/api/v1/*` endpoints too |
| **API4: Unrestricted Resource Consumption** | Partial (in-memory rate limiter in `firewall.ts`/`limit.ts`) | Add Traefik edge rate-limiting + Redis-backed distributed rate limiting in Stage 2 |
| **API5: Broken Function Level Auth** | Strong (`adminAccess.ts` default-deny for `/api/telebey/*`) | Enforce admin-only access on `/api/v1/metrics` and explicit auth guards on all `/api/v1/*` |
| **API6: Unrestricted Sensitive Business Flows** | Partial (internal `request_key` on orders) | Implement standard HTTP `Idempotency-Key` engine with SHA-256 payload fingerprint (`409` on mismatch) |
| **API7: Server-Side Request Forgery (SSRF)** | **Gap Found** | Implement `ssrf.ts` blocking `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.169.254` (AWS IMDS), `::1`, `fc00::/7`, and non-HTTP(S) schemes |
| **API8: Security Misconfiguration** | Good (CSP, HSTS, COOP, CORP, non-root Docker) | Add explicit strict CORS allowlist for `/api/v1/*` (never `*` with credentials), add Trivy + `pnpm audit` CI gates |
| **API9: Improper Inventory Management** | **Gap Found** | Publish live OpenAPI 3.1.0 spec at `/api/v1/openapi.json` and version all public/mobile endpoints under `/api/v1/` |
| **API10: Unsafe Consumption of APIs** | Good (timeouts + webhook signature verification) | Add outbound SSRF checks + structured provider/webhook failure counters in Prometheus |

---

## 3. Existing Architecture

```mermaid
flowchart LR
  Web["Telebey Website\n(Browser SSR)"] --> Core["apps/telebey\n(SvelteKit Node :3006)"]
  IOS["Telebey iOS App"] --> Core
  Admin["Diraco Admin\n(Nuxt :3001)"] --> Core
  Admin --> Social["apps/telebey-social\n(Node :3008)"]
  Core --> SQLite["Encrypted SQLite\n(.data/telebey.sqlite)"]
  Core --> DotNet["ArabicDiraco .NET API\n(:5000 Identity/CMS)"]
  Core --> Suppliers["eSIM Suppliers\n(Firsty/MirageTEL/Telnyx/Zetexa/Sudarva)"]
  Core --> Stripe["Stripe Checkout & Webhooks"]
  Core --> Slack["Telebey Slack\n(8 Isolated Bots)"]
  Social --> SocialDB["SQLite Queue\n(telebey-social.sqlite)"]
  Social --> SocialAPIs["Meta / WhatsApp / Telegram / Discord / X / etc."]
  Social --> Slack
```

---

## 4. Proposed Target Architecture (Modular Monolith + Edge Gateway)

> **Design Principle:** Avoid premature microservices sprawl. Keep **Telebey Core** as a clean **Modular Monolith** with strict domain boundaries (`Auth`, `Customers`, `Catalog`, `Orders/Billing`, `SIM/eSIM`, `HomeNet`, `Business`, `Cloud`, `Telemetry`), fronted by **Traefik v3** for TLS/routing/edge rate-limiting and observed by **Prometheus + Grafana + Loki**.

```mermaid
flowchart TD
  Clients["Website · iOS App · Android App · Partner APIs"] --> Edge["Traefik v3 API Gateway\n(Auto TLS 1.3 · Rate Limit · CORS · X-Request-Id)"]
  AdminUI["Diraco Admin Console\n(3FA + RBAC)"] --> Edge

  Edge -->|"/api/v1/* & SSR"| Core["Telebey Core (Modular Monolith)\n/api/v1 · OpenAPI 3.1 · Idempotency · SSRF Guard"]
  Edge -->|"/webhooks/*"| Social["Telebey Social Chatbot\n(11 Official Platforms · Queue · Approvals)"]

  subgraph CoreDomains ["Telebey Core Domain Modules"]
    Auth["Auth & Sessions\n(AUTHENTIC OIDC + MFA)"]
    Catalog["Catalog & Pricing\n(Plans · HomeNet · Shop)"]
    Billing["Orders & Billing\n(Stripe + Idempotency)"]
    Telecom["Telecom Provider Layer\n(Firsty · MirageTEL · Telnyx · Zetexa · Sudarva)"]
    Devices["Mobile & Push Devices\n(iOS APNs · Android FCM)"]
    Audit["Security Watch & Audit\n(Firewall · Incidents · Telemetry)"]
  end

  Core --> CoreDomains
  Core --> DB["Primary DB\n(Stage 1: Encrypted SQLite/libSQL\nStage 2: PostgreSQL 16 + PgBouncer)"]
  Core -.->|"Stage 2 Distributed Cache/Limits"| Redis["Redis 7\n(Sessions · Rate Limits · Queues)"]
  Core --> Slack["Slack 8-Bot Ops & Approvals"]
  Core --> Suppliers["Wholesale eSIM Providers"]
  Core --> Stripe["Stripe Payments"]

  Prom["Prometheus"] -->|"/api/v1/metrics"| Core
  Loki["Loki"] --> Grafana["Grafana Dashboards & Alerts"]
  Prom --> Grafana
```

---

## 5. Open-Source Technology Comparison Matrix

| Technology | Category | License | Security | Perf / Scale | Ops Cost / Complexity | Compatibility | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Traefik v3** | Edge Proxy / Gateway | MIT | High (Auto ACME TLS, strict middleware) | High (Go) | **Very Low** (single binary/container, Docker labels) | Excellent with Docker & AWS EC2 | **ADOPT NOW** (Primary Gateway) |
| **Kong** | API Gateway | Apache 2.0 (CE) | High | High | Medium-High (needs Postgres or DB-less config) | Good, overkill for Stage 1 | Defer (Stage 3 if public API marketplace grows) |
| **KrakenD** | API Gateway | Apache 2.0 | High | Very High | Medium (stateless aggregation) | Best for many microservices | Skip (we use Modular Monolith) |
| **PostgreSQL 16** | Primary Relational DB | PostgreSQL License | Excellent (RLS, TLS, roles) | Very High | Low (AWS RDS / Managed) | Clean migration from SQLite SQL | **ADOPT STAGE 2** (before multi-node scale) |
| **Redis 7** | Cache / Rate Limit / Queue | RSALv2 / SSPL (or **Valkey** BSD-3) | High (ACL, TLS) | Ultra High | Low (single container / ElastiCache) | Easy drop-in behind `fastCache.ts` | **ADOPT STAGE 2** (prefer **Valkey** BSD-3 for open licensing) |
| **Keycloak** | Identity / OIDC | Apache 2.0 | Excellent | High | High (JVM RAM + ops) | Redundant with AUTHENTIC + Admin 3FA | Skip (keep AUTHENTIC OIDC + Admin 3FA) |
| **RabbitMQ** | Message Broker | MPL 2.0 | High | High | Medium | Overkill until >100k jobs/day | Defer (Stage 3 if async volume outgrows SQLite/Redis) |
| **Apache Kafka** | Event Streaming | Apache 2.0 | High | Extreme | Very High | Massive overkill right now | Skip |
| **Temporal** | Durable Workflows | MIT | High | High | High (cluster + DB) | Useful only for complex multi-day telecom sagas | Defer (Stage 3) |
| **Prometheus** | Metrics & Alerting | Apache 2.0 | High (pull model) | High | **Very Low** | Native `/api/v1/metrics` text format | **ADOPT NOW** |
| **Grafana** | Dashboards & Alerts | AGPLv3 | High | High | **Low** | Pairs natively with Prometheus & Loki | **ADOPT NOW** |
| **Loki** | Log Aggregation | AGPLv3 | High | High | **Low** (no full-text index cost) | Pairs with Docker JSON logs | **ADOPT NOW** |
| **OpenTelemetry** | Distributed Tracing | Apache 2.0 | High | High | Low-Medium | Propagate `X-Request-Id` now, OTLP exporter Stage 2 | **ADOPT INCREMENTALLY** |
| **Infisical** | Secrets Management | MIT (Core) | High (audit + rotation) | High | Low-Medium (or AWS Secrets Manager) | Clean env injection for Docker | **RECOMMENDED STAGE 2** (over HashiCorp Vault BSL) |
| **HashiCorp Vault** | Secrets Management | **BSL 1.1** (non-OSI) | Excellent | High | High (unseal ops) | License & ops heavier than Infisical/AWS SM | Skip (prefer AWS Secrets Manager / Infisical) |
| **OWASP ASVS & API Top 10** | Security Standard | CC BY-SA 4.0 | Gold Standard | N/A | Zero | Direct checklist for CI & code reviews | **ADOPT NOW** |

---

## 6. Database Optimization & Non-Destructive Migration Plan

### Implemented Immediately (Zero Data Loss, Zero Downtime)
- SQLite `PRAGMA synchronous = NORMAL`, `temp_store = MEMORY`, `cache_size = -16000` (16 MB RAM page cache) while preserving single-file encrypted `age`+`tar` backup compatibility.
- Added 11 B-Tree indexes across `telebey_plans`, `telebey_orders`, `telebey_sims`, `telebey_notices`, `telebey_messages`, `telebey_community_posts`, `telebey_community_replies`, `telebey_products`, `telebey_stores`, `telebey_countries`.
- Added dedicated tables for new Stage 1 features (`telebey_idempotency`, `telebey_mobile_devices`) using `CREATE TABLE IF NOT EXISTS` (strictly additive, zero destructive alterations).

### Stage 2 — Zero-Downtime SQLite → PostgreSQL 16 Migration Plan (Requires Explicit Approval)
1. Provision managed **PostgreSQL 16** (AWS RDS Multi-AZ in `ap-southeast-1`, TLS required, least-privilege app role, read-only analytics role) + **PgBouncer** transaction pooling.
2. Mirror schema DDL in PostgreSQL using idempotent versioned SQL migrations (`migrations/0001_initial.sql`).
3. Run offline/online dual-read verification script comparing row counts & SHA-256 checksums per table (`telebey_plans`, `telebey_orders`, `telebey_sims`, `telebey_homes`, `telebey_companies`, `telebey_messages`).
4. Brief maintenance window (< 2 min): take final encrypted `age` backup, export decrypted snapshot, import into PostgreSQL, verify row counts & integrity, flip `DATABASE_DRIVER=postgres`, keep SQLite snapshot untouched for instant rollback.

---

## 7. Phased Backend Modernization Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| **Phase 1: Audit** | Full audit of 108 routes, auth, DB, suppliers, Docker, security controls | **Complete** |
| **Phase 2: Architecture & OSS Selection** | Target modular monolith, Traefik + Prometheus + Grafana + Loki, OWASP checklist, DB migration plan | **Complete** |
| **Phase 3: Unified `/api/v1/*` & Performance** | `X-Request-Id` tracing, `/api/v1/{health,openapi.json,docs,plans,me,orders,sims,devices,metrics}`, idempotency engine, fastCache + CMS SWR cache + SQLite indexes | **Implementing Now** |
| **Phase 4: Security Hardening** | SSRF guard (`ssrf.ts`), strict `/api/v1/*` CORS allowlist, Prometheus auth/webhook/provider failure telemetry, CI `pnpm audit` + Trivy scanning | **Implementing Now** |
| **Phase 5: Mobile & Provider Integration** | iOS & Android push token registration (`/api/v1/devices`), unified `/api/v1/me` sync, 5 switchable eSIM adapters + Dubai SPN gate | **Implementing Now** |
| **Phase 6: Staging, Load & Production Rollout** | Automated API/security/idempotency tests, Traefik + Prometheus + Grafana stack, blue/green deployment & rollback runbook | **Ready for Staging Approval** |
