# GitHub Candidate Repository Evaluation Report

Live upstream audit executed via GitHub API on **2026-12-29** before designing Next Level 05 integrations.

## Classification Key
- **A:** Ready for integration (actively maintained, clear license fit, direct operational value)
- **B:** Suitable with modifications / strict service boundary
- **C:** Useful as a library or architectural reference only
- **D:** Not suitable for Telebey's stack
- **E:** Requires commercial licensing or strict AGPL/copyleft legal verification

## Evaluated Repositories

| Repository | Lang | Stars | Last Push | Open Issues | License | Class | Engineering Verdict |
| --- | --- | ---: | --- | ---: | --- | :---: | --- |
| `Kong/kong` | Lua | 44,578 | 2026-12-25 | 259 | Apache-2.0 | **A** | **Integrated** (`infra/kong/kong.yml` DB-less gateway: rate limit, correlation IDs, CORS, IP ACL). |
| `traefik/traefik` | Go | 66,238 | 2026-12-24 | 1,147 | MIT | **A** | **Integrated** (`infra/docker-compose.stack.yml` automatic ACME TLS edge). |
| `valkey-io/valkey` | C | 28,192 | 2026-12-29 | 1,334 | BSD-3-Clause | **A** | **Integrated** — Linux Foundation drop-in Redis fork with clean BSD-3-Clause license. |
| `postgres/postgres` | C | 23,397 | 2026-12-29 | 0 | PostgreSQL | **A** | **Staged** (`infra/migrations/postgres/0001_telebey_domains.sql` 9-domain schema). |
| `prometheus/prometheus` | Go | 68,526 | 2026-12-29 | 1,339 | Apache-2.0 | **A** | **Integrated** (scrapes `/api/v1/metrics` with alert rules in `infra/prometheus/alerts.yml`). |
| `open-telemetry/opentelemetry-collector` | Go | 7,934 | 2026-12-29 | 779 | Apache-2.0 | **A** | **Ready** as OTLP sidecar receiver for distributed traces & logs. |
| `tmforum-apis` (`TMF620`/`622`/`637`) | OpenAPI | — | Active | — | Apache-2.0 | **A** | **Integrated** via thin adapters (`/api/v1/tmf/*`) over Telebey's existing catalog, orders & inventory. |
| `grafana/grafana` | Go/TS | 78,633 | 2026-12-29 | 3,131 | **AGPL-3.0** | **A / E** | **Internal Ops Only** — unmodified container (`infra/grafana/dashboards/*`). Never embed in white-label resale without commercial license. |
| `keycloak/keycloak` | Java | 38,805 | 2026-12-29 | 3,910 | Apache-2.0 | **B** | Keep AUTHENTIC OIDC for Diraco SSO; add Keycloak sidecar only if B2B tenants require federated SAML realms. |
| `cgrates/cgrates` | Go | 535 | 2026-12-28 | 73 | **AGPL-3.0** | **B / E** | **Isolated RPC Adapter Only** (`b2b/cgratesAdapter.ts`). Zero AGPL code embedded; optional external JSON-RPC container for CDR rating. |
| `signalwire/freeswitch` | C | 5,403 | 2026-12-29 | 1,365 | MPL-1.1 | **B** | Deferred until Voice/SIP & Local Numbers launch; run as standalone media/SBC container. |
| `killbill/killbill` | Java | — | Active | — | Apache-2.0 | **C** | Permissive Apache-2.0 reference/option if heavy postpaid billing ever outgrows Stripe + Telebey core. |
| `open5gs/open5gs` | C | — | Active | — | **AGPL-3.0** | **B / E** | Already modeled in `telebeyStore.ts` (`Open5gsSubscriber`); run strictly as unmodified network-core container. |
| `cablelabs/os-provisioning` | PHP | 93 | 2026-06-22 | 7 | Apache-2.0 | **C** | DOCSIS cable-modem OSS in PHP; useful only as reference, not applicable to mobile eSIM/SM-DP+. |
| `iNextrix/ASTPP` | PHP | 183 | 2026-11-24 | 85 | **AGPL-3.0** | **D / E** | PHP VoIP billing suite under AGPL-3.0; conflicts with TypeScript/SvelteKit eSIM architecture and commercial licensing goals. |
| `redis/redis` | C | 78,187 | 2026-12-29 | 3,249 | RSALv2 / SSPLv1 / AGPL-3.0 | **E** | Replaced by `valkey-io/valkey` (BSD-3-Clause) to eliminate cloud/B2B resale licensing risk. |
