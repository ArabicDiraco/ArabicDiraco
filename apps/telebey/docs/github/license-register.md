# Open-Source License Register & Commercial Governance

Telebey retains 100% ownership of its proprietary TypeScript/SvelteKit core (`apps/telebey/src/`). No third-party source repositories are copied into Telebey's source tree.

## Commercial License Risk Matrix

| License | Risk Level for B2B SaaS / White-Label | Telebey Engineering Policy | Applicable Repositories |
| --- | --- | --- | --- |
| **MIT / BSD-3-Clause / PostgreSQL** | Low (Permissive) | Safe for direct integration, containers, and commercial B2B resale with attribution notice. | `traefik`, `valkey`, `postgres` |
| **Apache-2.0** | Low (Permissive + Patent Grant) | Safe for direct integration, OpenAPI specs, sidecars, and B2B distribution with `NOTICE` attribution. | `kong`, `keycloak`, `prometheus`, `opentelemetry-collector`, `tmforum-apis`, `killbill`, `cablelabs/os-provisioning` |
| **MPL-1.1** | Medium (File-Level Copyleft) | Modifications to MPL files must be shared; keep unmodified as a separate network container service. | `freeswitch` |
| **AGPL-3.0** | **HIGH (Network Copyleft)** | **NEVER** embed, statically link, or copy into Telebey proprietary code. Run ONLY as an unmodified separate container over RPC/HTTP (internal ops or isolated service), or obtain a commercial license before modifying or white-labeling. | `cgrates`, `ASTPP`, `grafana`, `open5gs` |
| **RSALv2 / SSPLv1** | **HIGH (Cloud Resale Restriction)** | Avoid for multi-tenant B2B/managed offerings; replace with permissive Linux Foundation fork (`valkey`). | `redis` |

## Mandatory Upgrade & Compliance Checklist
1. Pin container tags to immutable digests or exact semver versions in `infra/docker-compose.stack.yml`.
2. Run Trivy CVE scans in `infra/ci/telebey-ci.yml` before promoting to staging or production.
3. Never modify upstream AGPL/MPL source files inside Telebey repositories.
4. Obtain legal counsel review before bundling any AGPL-licensed UI into customer-facing white-label portals.
