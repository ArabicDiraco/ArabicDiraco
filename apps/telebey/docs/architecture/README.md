# Telebey Architecture Overview

Telebey uses a **modular monolith** backend core (`apps/telebey`) fronted by an API Gateway (Kong Gateway 3.x DB-less or Traefik v3) so that the Telebey Website, iOS App, Android App, Admin Dashboard, and Telecom Providers communicate exclusively through one versioned `/api/v1/*` API surface.

> **Principle:** Neither the website nor mobile apps ever access databases directly. All business rules, idempotency, RBAC, provider adapters, and webhook verification live inside `src/lib/server/`.

## Target System Architecture

```mermaid
flowchart TB
    subgraph Clients["Telebey Clients"]
        Web["Telebey Website\n(telebey.com)"]
        iOS["Telebey iOS App"]
        Android["Telebey Android App"]
        Admin["Admin Dashboard"]
    end

    subgraph Edge["Edge & API Gateway"]
        GW["Kong Gateway 3.x / Traefik v3\nTLS · Correlation ID · Rate Limit · IP ACL"]
    end

    subgraph Core["Telebey Central Backend Core (/api/v1)"]
        Auth["Identity & 7-Role RBAC\n(core/rbac.ts · AUTHENTIC / OIDC)"]
        API["14 Domain APIs\nauth · users · accounts · subscriptions\nesim · sim · numbers · packages · usage\nbilling · payments · providers · notifications · admin"]
        Resilience["Resilience Layer\nCircuit Breakers · Idempotent Retries"]
        Queue["Async Job Queue + DLQ\n(core/jobQueue.ts -> RabbitMQ-ready)"]
        Webhooks["Centralized Webhook Engine\n(HMAC · 5m Replay Guard · Dedupe)"]
        Providers["ITelecomProvider Framework\n(providers/engine.ts)"]
    end

    subgraph External["External Integrations"]
        Telco["Switchable Providers\nFirsty · MirageTEL · Telnyx\nZetexa · Sudarva · Mock"]
        Stripe["Stripe Payments"]
        Slack["Slack Operations Bots"]
        Social["Telebey Social Chatbot\n(apps/telebey-social)"]
    end

    subgraph Data["Data & Cache"]
        DB["Encrypted SQLite (Active)\nPostgreSQL 16 9-Domain Target"]
        Cache["In-Process FastCache + Valkey/Redis"]
    end

    subgraph Obs["Observability"]
        Prom["Prometheus (/api/v1/metrics)"]
        Graf["Grafana Dashboards"]
        Loki["Loki Structured Logs"]
    end

    Clients --> GW --> API
    API --> Auth
    API --> Resilience --> Providers --> Telco
    API --> Stripe
    API --> Queue --> Slack
    Telco --> Webhooks --> Queue
    Stripe --> Webhooks
    GW --> Social
    Core --> DB
    Core --> Cache
    Core --> Prom --> Graf
    Core --> Loki
```

## Core Design Decisions

1. **Modular Monolith First:** Clear logical boundaries inside `src/lib/server/core/` and `src/lib/server/providers/` avoid premature distributed-systems overhead while keeping every module extractable into an independent service later.
2. **Backward Compatibility:** All legacy `/api/telebey/*` routes continue functioning untouched alongside `/api/v1/*`.
3. **Zero-Trust Boundaries:** Public clients hit Kong/Traefik → firewall/shape validator → session/bearer auth → RBAC permission check → domain handler.
4. **Unified Mobile & Web Logic:** Website, iOS, Android, and Admin all consume `/api/v1/*` with identical response envelopes (`{ ok, data, meta: { requestId, version, timestamp } }`) and error envelopes (`{ ok: false, error: { code, message, details }, meta }`).
