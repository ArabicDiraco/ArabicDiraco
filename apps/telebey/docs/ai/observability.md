# AI Execution Observability & Langfuse Compatibility

Telebey captures structured telemetry for every AI agent hop in `src/lib/server/ai/observability.ts` (`telebey_ai_traces`), exposed via `GET /api/v1/ai/observability` (Admin RBAC required).

## 1. Tracked Trace Fields

Every `trc_...` trace record captures:
- `traceId` (`orc_...`) — Correlates multi-hop orchestrations end-to-end
- `agentId` & `promptVersion` — Exact agent and prompt revision executed
- `modelId` — Routed model identifier
- `inputTokens` & `outputTokens` — Token consumption per hop
- `costUsd` — Calculated spend in USD
- `latencyMs` — Execution latency in milliseconds
- `toolCalls` — Allowlisted backend tools invoked during the hop
- `status` — `succeeded`, `failed`, or `awaiting_approval`
- `approvalRequested` — Boolean indicator for Level 3 governance escalation

## 2. Aggregated Analytics (`GET /api/v1/ai/observability`)

- **Totals:** total executions, input/output tokens, total USD cost, average latency (ms), failed executions, approval requests, and `humanApprovalRatePct`.
- **By Agent:** per-agent call count, average latency, and token totals.
- **Recent Traces:** latest 25 traces ordered newest-first.
- **Model Routing Verification:** live confirmation that `containsSensitiveData: true` blocks unapproved external models.

## 3. Langfuse Export Path

Setting `LANGFUSE_BASE_URL` (plus server-side Langfuse keys in environment variables, never Git) enables dual-export compatibility with self-hosted MIT-licensed Langfuse for prompt A/B evaluation and trace inspection alongside Telebey's local SQLite/PostgreSQL audit store.
