# Telebey Autonomous Infrastructure Operations

The Autonomous Infrastructure Control Center (`src/lib/server/ops/controlCenter.ts`) continuously observes Telebey's 12 core components, correlates anomalies, executes reversible Level 2 recovery actions, and escalates Level 3 changes to human approvers.

## Architecture Diagram

```mermaid
flowchart LR
    subgraph Monitored["12 Monitored Infrastructure Components"]
        Core["Backend Core · Website SSR · Mobile API"]
        Data["Primary DB · FastCache/Valkey · Async Queue"]
        Edge["Kong/Traefik · DNS/SSL · Storage · Network"]
        Ext["Telecom Providers · Stripe Payments"]
    end

    subgraph Control["Autonomous Ops Control Center (/api/v1/ops)"]
        CC["controlCenter.ts\nUnified Health & Scores"]
        AI["aiOps.ts\nSecret-Scrubbed Telemetry Analysis"]
        Perm["permissions.ts\nL1 Observe / L2 Controlled / L3 Approval"]
        Heal["selfHealing.ts\nAudited Recovery Playbooks"]
        Inc["incidentEngine.ts\nP0-P3 Incidents & Daily Report"]
    end

    subgraph Human["Governance & Observability"]
        Prom["Prometheus + Grafana"]
        Slack["Slack Ops & Human Approval"]
    end

    Monitored --> CC --> AI --> Perm
    Perm -->|Level 2 Approved| Heal --> Inc
    Perm -->|Level 3 Blocked| Slack
    CC --> Prom
    Inc --> Slack
```

## Unified Control Center API (`/api/v1/ops/*`)

| Endpoint | Purpose | RBAC |
| --- | --- | --- |
| `GET /api/v1/ops` | Live health scores, CPU/RAM/disk, latency, error rate & incidents for all 12 components | `system:metrics` / `system:audit` |
| `GET /api/v1/ops?report=daily` | Daily infrastructure health report | `system:metrics` / `system:audit` |
| `GET/POST /api/v1/ops/incidents` | P0–P3 incident tracker with full resolution history | `system:audit` / `system:config` |
| `POST /api/v1/ops/heal` | Controlled self-healing & isolated staging fault simulation | `system:config` / `system:metrics` |
| `POST /api/v1/ops/ai-analyze` | Secret-scrubbed anomaly & root-cause analysis | `system:metrics` / `system:audit` |
| `GET /api/v1/ops/capacity` | Historical resource trends, 7d/30d forecasts & recommendations | `system:metrics` |
| `GET /api/v1/ops/dr` | Verified encrypted backups, RPO/RTO & disk alerts | `system:audit` |
| `GET /api/v1/ops/security` | SecOps posture, tamper-evident log chain & drift checks | `system:audit` |
| `GET/POST /api/v1/ops/providers` | Per-provider health scores & mid-transaction failover guard | `providers:read` / `providers:manage` |
