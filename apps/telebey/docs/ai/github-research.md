# GitHub-First Open-Source AI Stack Evaluation (Next Level 10)

Before writing custom code, Telebey evaluated mature open-source projects across agent orchestration, model routing, observability, and durable workflow automation.

## Evaluation Matrix

| Project | Repository | License | Classification | Telebey Decision |
|---|---|---|---|---|
| **LangGraph** | `langchain-ai/langgraph` | MIT (core library); Elastic License 2.0 (LangGraph Platform server) | **A — Ready (Pattern & Core)** | Adopted deterministic typed state-graph orchestration with explicit hop caps and cycle detection directly in Telebey's TypeScript backend (`orchestrator.ts`) — zero Python sidecar overhead while preserving clean LangGraph compatibility. |
| **CrewAI** | `crewAIInc/crewAI` | MIT (core) | **C — Reference Only** | Evaluated role-based delegation patterns; rejected running a second overlapping Python agent runtime alongside Telebey's TypeScript backend to avoid framework duplication and RBAC fragmentation. |
| **Dify** | `langgenius/dify` | Modified Apache-2.0 (prohibits multi-tenant SaaS white-label resale without commercial license) | **E — Rejected for Core** | Rejected due to license restrictions on multi-tenant B2B resale and heavy operational footprint (~11 containers: API, Worker, Web, Sandbox, Weaviate/Qdrant, Redis, Postgres, Nginx). |
| **LiteLLM** | `BerriAI/litellm` | MIT (core proxy; Enterprise tier for SSO/RBAC) | **A — Ready for Integration** | Adopted as optional centralized LLM gateway via `LITELLM_BASE_URL` / `AI_GATEWAY_URL` inside `modelRouter.ts`, with deterministic local fallback and `approvedForSensitiveData` allowlist enforcement. |
| **Langfuse** | `langfuse/langfuse` | MIT (core OSS) | **A — Ready for Integration** | Adopted Langfuse-compatible trace schema (`traceId`, `promptVersion`, `modelId`, `inputTokens`, `outputTokens`, `costUsd`, `latencyMs`, `toolCalls`) in `observability.ts`, ready for `LANGFUSE_BASE_URL` export. |
| **Temporal** | `temporalio/temporal` | MIT | **A — Ready for Scale-Out** | Adopted Temporal-compatible idempotent durable workflow checkpoints (`workflowAutomation.ts`) with `UNIQUE (idempotency_key)` and human approval pauses; ready to offload multi-day sagas to Temporal Server as volume grows. |
| **n8n** | `n8n-io/n8n` | Sustainable Use License (fair-code — internal business operations only; cannot be resold as embedded SaaS) | **E — Internal Ops Only** | Permitted strictly for internal back-office notifications (e.g., Slack digests) via authenticated Telebey APIs; never embedded in customer/reseller product paths. |

## Summary Architecture Decision

To avoid overlapping frameworks and preserve Telebey's single source of truth, the production core runs as a unified, zero-sidecar TypeScript AI layer (`src/lib/server/ai/*`) that speaks standard interfaces to **LiteLLM** (model gateway), **Langfuse** (trace analytics), **Temporal** (long-running sagas), and **PostgreSQL 16 + pgvector** (scale-out semantic knowledge index).
