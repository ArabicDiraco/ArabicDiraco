# Existing Backend vs Open-Source Integration Matrix

Following the rule **INTEGRATE BEFORE REPLACING**, every open-source candidate was compared directly against Telebey's existing working backend before writing a single adapter.

| Domain | Telebey Existing Implementation | Open-Source Candidate | Decision & Adapter Pattern |
| --- | --- | --- | --- |
| **Rating & Billing** | `pricingEngine.ts`, `priceItems.ts`, Stripe checkout (`orders/+server.ts`), `telebey_b2b_ledger` | `cgrates/cgrates` (AGPL-3.0), `ASTPP` (AGPL-3.0) | **Keep Telebey billing & Stripe.** Added optional AGPL-isolated `b2b/cgratesAdapter.ts` JSON-RPC bridge for future high-volume real-time CDR rating with automatic fallback to `pricingEngine.ts`. Rejected `ASTPP`. |
| **Telecom API Standards** | `/api/v1/packages`, `/api/v1/partner/orders`, `/api/v1/partner/subscriptions` | `tmforum-apis` (Apache-2.0) | **Selective Adapter Integration.** Added thin `/api/v1/tmf/` endpoints for `TMF620` (Catalog), `TMF622` (Ordering), and `TMF637` (Inventory) backed directly by Telebey's existing engines—zero duplicate tables. |
| **API Gateway** | SvelteKit `hooks.server.ts`, `firewall.ts`, `shapes.ts` | `Kong/kong` (Apache-2.0) + `traefik/traefik` (MIT) | **Layered Edge Integration.** Keep SvelteKit firewall/shapes as defense-in-depth; place Kong/Traefik at edge (`infra/kong/kong.yml`, `docker-compose.stack.yml`). |
| **Caching** | In-process SWR `fastCache.ts` | `valkey-io/valkey` (BSD-3-Clause) over `redis/redis` | **Extend, Don't Replace.** Keep `fastCache.ts` for ultra-low-latency single-node reads; add Valkey container for multi-replica shared cache. |
| **Identity & Access** | AUTHENTIC OIDC + 7-role `core/rbac.ts` + `tbp_` Partner keys | `keycloak/keycloak` (Apache-2.0) | **Keep AUTHENTIC + RBAC.** Defer Keycloak until enterprise B2B tenants require dedicated SAML federation realms. |
| **Database** | Encrypted SQLite + `backup.ts` (`age` + Ed25519) | `postgres/postgres` (PostgreSQL License) | **Additive Migration Path.** Keep encrypted SQLite working; staged 9-domain PG16 schema in `infra/migrations/postgres/0001_telebey_domains.sql`. |
| **Observability** | `telemetry.ts` (`/api/v1/metrics`), `ops/controlCenter.ts` | `prometheus`, `grafana`, `opentelemetry-collector` | **Integrated.** Prometheus scrapes `/api/v1/metrics`; Grafana dashboards in `infra/grafana/dashboards/`; OpenTelemetry collector ready as sidecar. |
| **Voice / SIP** | Not yet launched (eSIM/data first) | `signalwire/freeswitch` (MPL-1.1) | **Deferred Sidecar.** Integrate as isolated SBC/media container when voice & local MSISDNs launch. |
