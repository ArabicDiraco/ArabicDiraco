# AI Security, Privacy & Governance Controls

## 1. Defense-in-Depth Guardrails

1. **Enterprise RBAC Enforcement:** All AI management, orchestration, workflow, and observability endpoints require authenticated admin sessions with explicit permissions (`ai:agents_read`, `ai:command`, `system:config`). Customer accounts receive `403 FORBIDDEN`.
2. **Anti-Privilege-Escalation Guard:** `assertNotAiPrivilegeEscalation('ai_agent', prompt)` rejects any prompt attempting to elevate roles, override RBAC, or disable security controls (`403 AI_PRIVILEGE_ESCALATION_BLOCKED`).
3. **Level 3 Human Approval Interception:** Any prompt or workflow involving refunds, transfers, balance changes, credit approvals, contract signing, external publishing, paid campaigns, production deploys, or secret rotation never executes mutations (`mutationsExecuted: false`); instead, it creates a pending `APR-...` approval request for authorized human review.
4. **Loop & Cost Runaway Protection:** Pipelines are strictly capped at `MAX_HOPS = 5` and reject cyclic agent handoffs (`400 AGENT_LOOP_PREVENTED`).
5. **Emergency Agent Kill Switch:** Admins can disable any individual agent in real time (`POST /api/v1/ai/agents`), immediately returning `409 AGENT_DISABLED` on any pipeline referencing it.
6. **Strict Tenant Isolation in Knowledge Retrieval:** Unauthenticated/customer callers are locked to `tenant_scope IN ('public')`; private `tenant:<orgId>` documents can never leak across tenants.
7. **Sensitive-Data Model Allowlist:** `selectModelRoute(..., containsSensitiveData: true)` strips any model marked `approvedForSensitiveData: false`, ensuring customer PII and financial data never leave approved infrastructure.
8. **Tamper-Evident Audit Chain:** Every agent hop, config change, and durable workflow execution appends a hash-chained entry to `telebey_governance_audit`.
9. **Zero Secret Exposure:** No API keys, OAuth secrets, database credentials, or Slack/LiteLLM/Langfuse tokens are stored in code, prompts, traces, or Git.
