# Durable Business Workflow Automation (Temporal-Compatible)

Telebey implements durable, idempotent workflow orchestration in `src/lib/server/ai/workflowAutomation.ts` (`telebey_durable_workflows`), accessible via `GET/POST /api/v1/ai/workflows`.

## 1. Supported Workflows

| Workflow Type | Execution Behavior | Human Approval Gate |
|---|---|---|
| `customer_onboarding` | Validates context & publishes deduplicated realtime event | No |
| `partner_onboarding` | Validates payload & pauses at `awaiting_approval` (`partner_kyb`) | **Yes (`APR-...`)** |
| `provider_sync` | Probes active provider & syncs MNO operator matrix via Telecom NOC | No |
| `subscription_notification` | Publishes deduplicated customer subscription notification event | No |
| `invoice_generation` | Validates billing payload & pauses at `awaiting_approval` (`financial`) | **Yes (`APR-...`)** |
| `payment_reconciliation` | Runs `runFinancialReconciliation()` verifying double-entry trial balance with `autoAdjustmentDisabled=true` | No (read-only audit) |
| `support_ticket_routing` | Classifies & dispatches deduplicated support routing event | No |
| `incident_notification` | Dispatches deduplicated incident alert event | No |
| `operational_reporting` | Dispatches deduplicated scheduled operational report event | No |

## 2. Idempotency & Duplicate Financial Protection

- Every execution requires an `Idempotency-Key` header (or `idempotencyKey` body field, minimum 6 characters).
- The `telebey_durable_workflows` table enforces `UNIQUE (idempotency_key)`.
- Replaying the same `Idempotency-Key` returns HTTP `200` with `{ replayed: true, run }` pointing to the original run ID and step checkpoints — guaranteeing zero duplicate invoices, reconciliation runs, or telecom provisioning triggers.

## 3. Temporal Scale-Out Path

Each workflow's discrete `WorkflowStepCheckpoint` list maps 1:1 to Temporal Activity functions so long-running multi-day partner KYB or carrier porting sagas can migrate onto a self-hosted MIT-licensed Temporal Server without changing the `/api/v1/ai/workflows` REST contract.
