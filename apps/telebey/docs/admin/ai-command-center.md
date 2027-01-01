# AI Command Center (8 Specialized Agents & Natural-Language Console)

Implemented in `src/lib/server/superadmin/aiCommandCenter.ts` and exposed at `GET/POST /api/v1/superadmin/ai-command` and `/superadmin`.

## The 8 Specialized Agents
1. **System Architect** (`system_architect`) — Architecture, OpenAPI 3.1 contracts, modular boundaries.
2. **DevOps Assistant** (`devops_assistant`) — Server CPU/RAM/disk, 12-component health, incidents, DR.
3. **Telecom Operations Assistant** (`telecom_ops`) — SIM/eSIM provisioning, provider outages, roaming, usage anomalies.
4. **Financial Analyst** (`financial_analyst`) — Confirmed vs pending revenue, margins, trial balance, discrepancies.
5. **Customer Support Assistant** (`customer_support`) — PII-safe customer case & order triage.
6. **Security Analyst** (`security_analyst`) — Tamper-evident logs, auth/webhook bursts, drift checks.
7. **Business Intelligence Agent** (`business_intelligence`) — Country/KSA/UAE/EU performance & reseller rankings.
8. **API Engineering Assistant** (`api_engineer`) — API latency, error rates, partner quotas, TM Forum specs.

## Structured Command Output
Every natural-language command clearly separates:
- `observations` (live verified facts fetched from backend services)
- `recommendations` (advisory engineering/business next steps)
- `completedActions` (read-only analysis performed)
- `approvalRequest` (created automatically when a command requests any sensitive mutation)
