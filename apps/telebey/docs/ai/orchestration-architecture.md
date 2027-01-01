# Telebey Central AI Orchestration Architecture

## 1. Design Principle: Extend, Never Rebuild

Telebey's AI Orchestrator extends the existing TypeScript/SvelteKit backend core (`apps/telebey/src/lib/server/ai/`) directly over existing verified services — Super Admin Executive Overview, Global Markets, B2B Reseller Hierarchy, Telecom NOC, Financial Double-Entry Ledger, OpenAPI 3.1 Spec, and Autonomous Ops Control Center.

No parallel database or duplicate business logic is introduced. Every AI agent invokes the exact same permission-controlled server modules used by the Website, Mobile Apps, Admin Dashboard, and Partner API.

## 2. High-Level Architecture

```mermaid
flowchart TD
    Admin["Admin / Authorized Caller"] --> API["/api/v1/ai/orchestrate"]
    API --> RBAC["Enterprise RBAC + Anti-Escalation Guard"]
    RBAC --> Orch["Central AI Orchestrator (LangGraph-Inspired State Graph)"]
    Orch --> LoopGuard["Loop & Hop Guard (MAX_HOPS=5, Cycle Rejection)"]
    Orch --> Registry["10-Agent Registry (SQLite: telebey_ai_agents)"]
    Orch --> Router["Central Model Router (LiteLLM / Data-Protection Allowlist)"]
    Orch --> KB["Tenant-Isolated Knowledge Index (pgvector-ready)"]
    Orch --> Approval["Level 3 Human Approval Queue (APR-...)"]
    Orch --> Obs["AI Observability (Langfuse-Compatible Traces)"]
    Orch --> Audit["Tamper-Evident SHA-256 Governance Audit Chain"]
```

## 3. Multi-Agent Collaboration Flows

### Executive Weekly Business Report (`executive_weekly_report`)
```mermaid
flowchart LR
    CEO["ceo_assistant"] --> BI["bi_agent"]
    BI --> FIN["finance_agent"]
    FIN --> TEL["telecom_ops"]
    TEL --> RPT["Grounded Executive Report"]
```

### Customer Support eSIM Triage (`support_esim_triage`)
```mermaid
flowchart LR
    SUP["customer_support"] --> TEL["telecom_ops"]
    TEL --> RES["Verified Troubleshooting Brief"]
```

### Security Incident Brief (`security_incident_brief`)
```mermaid
flowchart LR
    SEC["security_agent"] --> OPS["devops_agent"]
    OPS --> CEO["ceo_assistant"]
```

## 4. Core Source Modules

| Module | File | Responsibility |
|---|---|---|
| Orchestrator & Registry | `src/lib/server/ai/orchestrator.ts` | 10-agent registry, live enable/disable, hop execution, loop guard, Level 3 approval interception |
| Knowledge Index | `src/lib/server/ai/knowledgeBase.ts` | Tenant-isolated document indexing & permission-filtered retrieval |
| Model Router | `src/lib/server/ai/modelRouter.ts` | Complexity tiering (`fast`, `balanced`, `reasoning`), fallback chain, sensitive-data allowlist |
| Observability | `src/lib/server/ai/observability.ts` | Execution traces, prompt versioning, token/USD cost tracking, human approval rate |
| Workflow Automation | `src/lib/server/ai/workflowAutomation.ts` | Temporal-compatible idempotent durable business workflows with checkpointing |

## 5. API Surface

- `GET /api/v1/ai/agents` — List all 10 company agents and model routes.
- `POST /api/v1/ai/agents` — Live Admin activate/deactivate or model tier switch.
- `POST /api/v1/ai/orchestrate` — Run structured multi-agent pipelines with loop & escalation guards.
- `GET / POST /api/v1/ai/knowledge` — Tenant-isolated knowledge retrieval & approved ingestion.
- `GET / POST /api/v1/ai/workflows` — Durable idempotent business workflow execution.
- `GET /api/v1/ai/observability` — Langfuse-compatible AI metrics, traces, and model router status.
