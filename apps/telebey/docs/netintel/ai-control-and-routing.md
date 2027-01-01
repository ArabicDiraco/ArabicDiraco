# 9-Agent AI Network Control, 4-Level Approval Framework & Security

## 1. 4-Level AI Control & Approval Framework (`src/lib/server/netintel/networkAiControl.ts`)

| Level | Permitted Actions | Human Approval Required? |
|---|---|---|
| `LEVEL_1_READ_ONLY` | Inspect normalized telemetry, quality scores, roaming zones, maps, and incidents | No |
| `LEVEL_2_RECOMMENDATION` | Recommend provider routing shifts, incident root causes, or capacity actions citing explicit `supportingMeasurements` (`sampleId`, `metricValue`, `dataSource`) | No (advisory only; `mutationsExecuted: false`) |
| `LEVEL_3_APPROVED_EXECUTION` | Execute explicitly allowlisted reversible operational diagnostics with documented rollback procedure | Pre-authorized policy |
| `LEVEL_4_RESTRICTED` | Network configuration edits, provider contract changes, financial actions, or switching/rerouting live active customer connectivity | **Mandatory** — creates `APR-...` human approval request (`mutationsExecuted: false`) + rollback procedure |

## 2. Specialized Network AI Agents (`GET/POST /api/v1/netintel/ai`)

1. `network_monitoring`
2. `network_performance`
3. `roaming_intelligence`
4. `provider_reliability`
5. `network_incident`
6. `capacity_forecasting`
7. `network_security`
8. `routing_optimization`
9. `network_reporting`

## 3. Security & Anti-Leakage Guarantees

- All `/api/v1/netintel/*` endpoints and `/en/noc` enforce Admin/NOC RBAC (`403 FORBIDDEN` for `CUSTOMER`).
- Prompts and telemetry pass `scrubNetworkSecrets()` so provider credentials, Stripe/Slack tokens, and Bearer keys never enter logs, AI traces, or dashboards.
- Anti-privilege-escalation checks block RBAC bypass prompts with `403 AI_PRIVILEGE_ESCALATION_BLOCKED`.
