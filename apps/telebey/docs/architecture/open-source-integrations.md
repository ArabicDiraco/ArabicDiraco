# Open-Source Integration Architecture & Ownership Boundaries

Telebey maintains strict separation between **Telebey-owned proprietary business logic** and **external open-source services/standards**.

```mermaid
flowchart LR
    subgraph Edge["Permissive Open-Source Edge"]
        Kong["Kong Gateway (Apache-2.0)"]
        Traefik["Traefik v3 (MIT)"]
    end

    subgraph Proprietary["Telebey Proprietary Core (apps/telebey/src)"]
        API["/api/v1/* · /api/v1/partner/* · /api/v1/b2b/*"]
        TMF["TM Forum Open API Adapter (tmfAdapter.ts)"]
        B2B["Reseller Hierarchy · White-Label · Pricing · Markets"]
        Ops["Autonomous Ops · L1/L2/L3 Permissions · AI Assistants"]
        CGR["CGRateS RPC Adapter (cgratesAdapter.ts)"]
    end

    subgraph Data["Permissive Data & Cache"]
        PG["PostgreSQL 16 (PG License) / Encrypted SQLite"]
        Valkey["Valkey 8 (BSD-3-Clause)"]
    end

    subgraph Isolated["AGPL-3.0 Isolated Unmodified Containers"]
        Graf["Grafana (Internal Ops Only)"]
        CgrSvc["Optional CGRateS JSON-RPC Service"]
        O5GS["Optional Open5GS Core"]
    end

    Edge --> API
    API --> B2B
    API --> TMF
    API --> Ops
    B2B --> Data
    CGR -.->|JSON-RPC / SSRF + Circuit Breaker| CgrSvc
    API -.->|/api/v1/metrics -> Prometheus Apache-2.0| Graf
```

## Ownership & Upgrade Rules
1. Never fork or paste vendor source code into `apps/telebey/src/`.
2. External AGPL-3.0 systems communicate strictly over network protocols (JSON-RPC / HTTP / Prometheus scrape) as unmodified upstream containers.
3. Track upstream versions in `infra/docker-compose.stack.yml` and validate every upgrade in staging with `pnpm -C apps/telebey check && pnpm -C apps/telebey build` + full automated test suites before production rollout.
