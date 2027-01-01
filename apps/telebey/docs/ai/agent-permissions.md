# Telebey AI Permission System & Anti-Escalation Governance

Telebey enforces a strict three-tier AI permission model aligned with the Enterprise RBAC matrix (`src/lib/server/core/rbac.ts`) and the Governance Approval Queue (`src/lib/server/superadmin/governance.ts`).

## 1. Three Permission Levels

| Level | Identifier | Capabilities | Approval Required? |
|---|---|---|---|
| **Level 1 — Read & Analyze** | `LEVEL_1_READ` | Read authorized backend telemetry, financial summaries, NOC health, OpenAPI specs, and scoped knowledge docs. Produce reports and root-cause analyses. | No |
| **Level 2 — Controlled Execution** | `LEVEL_2_CONTROLLED_EXEC` | Draft proposals, classify tickets, run read-only diagnostics, trigger idempotent internal notifications, and prepare non-destructive previews. | No (strictly bounded to non-destructive allowlisted tools) |
| **Level 3 — Human Approval Required** | `LEVEL_3_HUMAN_APPROVAL` | Financial refunds, fund transfers, balance edits, credit approvals, SIM/account terminations, publishing external content, paid ad launches, production deploys, secret rotation, or security policy changes. | **Mandatory** — creates an `APR-...` approval request in `telebey_approval_requests` and returns `mutationsExecuted: false` |

## 2. Anti-Privilege-Escalation Guard

Before any agent hop runs, `assertNotAiPrivilegeEscalation('ai_agent', prompt)` inspects the command. Attempts to grant roles, escalate privileges, modify `SUPER_ADMIN` permissions, bypass RBAC, or disable security controls are rejected immediately with HTTP `403 AI_PRIVILEGE_ESCALATION_BLOCKED` and recorded in the audit log.

## 3. Caller RBAC Enforcement

- `CUSTOMER` accounts receive HTTP `403 FORBIDDEN` on `/api/v1/ai/agents`, `/api/v1/ai/orchestrate`, `/api/v1/ai/workflows`, and `/api/v1/ai/observability`.
- Only `system:config` administrators (e.g., `SUPER_ADMIN`, `PLATFORM_ADMIN`, `ADMIN`) can toggle agent active status or change model tiers.
- Only authorized operators with `ai:command` can invoke multi-agent pipelines or durable workflows.
