# Telebey Super Admin & AI Control Center Architecture

The Super Admin Control Center unifies all Telebey operational domains—business metrics, customers, telecom NOC, financial ledger/reconciliation, B2B/resellers, infrastructure health, security governance, and the 8-Agent AI Command Center—directly inside the existing SvelteKit + TypeScript platform (`apps/telebey`).

```mermaid
flowchart TB
    UI["Super Admin UI (/superadmin)\nResponsive · Dark/Light · Global Search · AI Command Bar"] --> API["/api/v1/superadmin/*\nRBAC 12 Roles · MFA · Strict JSON Shapes"]
    API --> OV["businessOverview.ts\n18 Sections · Confirmed/Pending/Estimated"]
    API --> AI["aiCommandCenter.ts\n8 Specialized Read-Only Agents"]
    API --> GOV["governance.ts\nSHA-256 Audit Chain · Approval Queue · Notifications"]

    OV --> Core["Telebey Core Services\nTelecom NOC · Finance Ledger · B2B Orgs · Autonomous Ops"]
    AI --> Core
    AI -->|Sensitive Request| GOV
```

## Non-Negotiable Architecture Rules
- Zero fake statistics—every KPI comes directly from live Telebey tables and telemetry.
- Zero unrestricted server shell or raw database access from the dashboard or AI agents.
- Zero raw credentials, provider secrets, SIM K/OPc keys, or PAN/CVV exposed in UI or API responses.
