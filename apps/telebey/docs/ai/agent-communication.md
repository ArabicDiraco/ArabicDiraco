# Controlled Agent-to-Agent Communication

Inter-agent collaboration in Telebey is strictly structured, bounded, and auditable. Free-form autonomous loops are prohibited by design.

## 1. Structured Task Envelope (`telebey_ai_agent_tasks`)

Every agent-to-agent handoff persists a normalized record containing:

- `taskId` (`tsk_...`) — Unique task identifier
- `traceId` (`orc_...`) — Shared distributed trace across all hops in the workflow
- `initiatingAgent` — Caller identity (`user:<admin>` or `agent:<previousAgentId>`)
- `assignedAgent` — Target registered agent ID
- `description` — Sanitized task description (max 300 chars stored)
- `contextRef` — Business entity or trace context reference
- `permissionScope` — Active permission tier (`LEVEL_1_READ` or `LEVEL_2_CONTROLLED_EXEC`)
- `status` — Execution state (`completed`)
- `result_json` — Grounded findings, tools invoked, and model ID used
- `auditId` — Matching SHA-256 governance audit entry ID

## 2. Loop & Runaway Prevention

The orchestrator enforces two hard invariants before executing the first hop:

1. **Max Hop Cap (`MAX_HOPS = 5`):** Any pipeline requesting more than 5 hops is rejected immediately with HTTP `400 AGENT_LOOP_PREVENTED`.
2. **Cycle Detection:** Any pipeline containing a repeated agent ID (e.g., `['ceo_assistant', 'bi_agent', 'ceo_assistant']`) is rejected immediately with HTTP `400 AGENT_LOOP_PREVENTED`.

## 3. Predefined Collaboration Pipelines

| Pipeline Name | Agent Chain | Purpose |
|---|---|---|
| `executive_weekly_report` | `ceo_assistant` → `bi_agent` → `finance_agent` → `telecom_ops` | Consolidated executive brief with confirmed/pending/estimated financials, market status, anomalies, and NOC health |
| `support_esim_triage` | `customer_support` → `telecom_ops` | Knowledge-grounded customer troubleshooting paired with real-time carrier/eSIM diagnostics |
| `security_incident_brief` | `security_agent` → `devops_agent` → `ceo_assistant` | SecOps posture + infrastructure telemetry + executive impact summary |
| `custom` | Caller-supplied `agentSequence` (≤5 unique enabled agents) | Flexible admin-approved investigation workflows |
