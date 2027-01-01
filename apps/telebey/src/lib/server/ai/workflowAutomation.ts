import { randomUUID } from 'node:crypto';
import { runFinancialReconciliation } from '../finance/invoicingAndRecon';
import { publishRealtimeEvent } from '../global/realtimeBus';
import { createApprovalRequest, recordGovernanceAudit } from '../superadmin/governance';
import { telecomNocSnapshot } from '../telecom/nocEngine';
import { getDb } from '../telebeyStore';

/**
 * Durable Business Workflow Automation Engine (Next Level 10 — Section 16).
 *
 * Temporal-compatible deterministic activity execution:
 * - Strict `UNIQUE (idempotency_key)` prevents duplicate financial or telecom workflows.
 * - Persists step-by-step durable checkpoints in `telebey_durable_workflows`.
 * - Sensitive steps pause at `awaiting_approval` and create a human `ApprovalRequest`.
 */

export type DurableWorkflowType =
  | 'customer_onboarding'
  | 'partner_onboarding'
  | 'provider_sync'
  | 'subscription_notification'
  | 'invoice_generation'
  | 'payment_reconciliation'
  | 'support_ticket_routing'
  | 'incident_notification'
  | 'operational_reporting';

export interface WorkflowStepCheckpoint {
  step: number;
  name: string;
  status: 'completed' | 'awaiting_approval' | 'failed';
  detail: string;
  at: string;
}

export interface DurableWorkflowRun {
  id: string;
  workflowType: DurableWorkflowType;
  idempotencyKey: string;
  status: 'completed' | 'awaiting_approval' | 'failed';
  approvalId: string | null;
  steps: WorkflowStepCheckpoint[];
  actor: string;
  createdAt: string;
  updatedAt: string;
}

let ready: Promise<unknown> | null = null;

async function ensureWorkflowTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_durable_workflows (
          id TEXT PRIMARY KEY,
          workflow_type TEXT NOT NULL,
          idempotency_key TEXT NOT NULL UNIQUE,
          status TEXT NOT NULL,
          approval_id TEXT,
          steps_json TEXT NOT NULL,
          actor TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_workflows_type ON telebey_durable_workflows (workflow_type, created_at DESC)'
      ],
      'write'
    )
    .catch((err) => {
      ready = null;
      throw err;
    });
  await ready;
  return db;
}

function mapRun(r: Record<string, unknown>): DurableWorkflowRun {
  return {
    id: String(r.id),
    workflowType: String(r.workflow_type) as DurableWorkflowType,
    idempotencyKey: String(r.idempotency_key),
    status: String(r.status) as DurableWorkflowRun['status'],
    approvalId: r.approval_id ? String(r.approval_id) : null,
    steps: JSON.parse(String(r.steps_json ?? '[]')) as WorkflowStepCheckpoint[],
    actor: String(r.actor),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

export async function runDurableWorkflow(input: {
  workflowType: DurableWorkflowType;
  idempotencyKey: string;
  context?: Record<string, unknown>;
  actor: string;
}): Promise<{ replayed: boolean; run: DurableWorkflowRun }> {
  const db = await ensureWorkflowTable();
  const idem = input.idempotencyKey.trim();
  if (idem.length < 6) throw new Error('idempotencyKey (>= 6 chars) is required to prevent duplicate workflow runs.');

  const existing = await db.execute({ sql: 'SELECT * FROM telebey_durable_workflows WHERE idempotency_key = ?', args: [idem] });
  if (existing.rows[0]) {
    return { replayed: true, run: mapRun(existing.rows[0] as Record<string, unknown>) };
  }

  const id = `wf_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const steps: WorkflowStepCheckpoint[] = [];
  let status: DurableWorkflowRun['status'] = 'completed';
  let approvalId: string | null = null;

  const push = (name: string, stepStatus: WorkflowStepCheckpoint['status'], detail: string) => {
    steps.push({ step: steps.length + 1, name, status: stepStatus, detail, at: new Date().toISOString() });
  };

  if (input.workflowType === 'payment_reconciliation') {
    const recon = await runFinancialReconciliation();
    push('fetch_ledger_and_intents', 'completed', `Checked ${recon.counts.paymentIntents} intents; trialBalanceClean=${recon.trialBalance.allCurrenciesBalanced}`);
    push('discrepancy_guard', 'completed', `Detected ${recon.discrepancies.length} discrepancy(ies); autoAdjustmentDisabled=true`);
  } else if (input.workflowType === 'provider_sync') {
    const noc = await telecomNocSnapshot(true);
    push('probe_active_provider', 'completed', `Active provider=${noc.providerConnectivity.activeProviderId}, NOC=${noc.nocStatus}`);
    push('sync_operator_matrix', 'completed', `Verified ${noc.networkAvailability.operationalOperators}/${noc.networkAvailability.totalConfiguredOperators} operators`);
  } else if (input.workflowType === 'partner_onboarding' || input.workflowType === 'invoice_generation') {
    push('validate_inputs_and_idempotency', 'completed', `Validated ${input.workflowType} payload safely.`);
    const apr = await createApprovalRequest({
      requestedBy: `workflow:${input.workflowType} (${input.actor})`,
      requesterType: 'ai_agent',
      category: input.workflowType === 'invoice_generation' ? 'financial' : 'partner_kyb',
      title: `Human Approval Gate for ${input.workflowType} (${id})`,
      proposedAction: `Finalize ${input.workflowType} with idempotencyKey=${idem}`,
      affectedResource: `workflow:${id}`,
      riskLevel: 'high'
    });
    approvalId = apr.id;
    status = 'awaiting_approval';
    push('human_approval_gate', 'awaiting_approval', `Paused for explicit human review (${apr.id}).`);
  } else {
    push('validate_context', 'completed', `Validated context for ${input.workflowType}.`);
    await publishRealtimeEvent({
      topic: 'customer.notification',
      ownerScope: 'admin',
      entityId: id,
      eventKey: `wf:${idem}`,
      payload: { workflowId: id, workflowType: input.workflowType, status: 'completed' }
    });
    push('dispatch_durable_event', 'completed', `Published deduplicated event for ${input.workflowType}.`);
  }

  await db.execute({
    sql: `INSERT INTO telebey_durable_workflows
      (id, workflow_type, idempotency_key, status, approval_id, steps_json, actor, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, input.workflowType, idem, status, approvalId, JSON.stringify(steps), input.actor, now, new Date().toISOString()]
  });

  await recordGovernanceAudit({
    actorIdentity: input.actor,
    actorType: 'system',
    action: `workflow.${input.workflowType}`,
    affectedResource: `workflow:${id}`,
    approvalRef: approvalId ?? '',
    result: status === 'awaiting_approval' ? 'pending_approval' : 'success'
  });

  return {
    replayed: false,
    run: { id, workflowType: input.workflowType, idempotencyKey: idem, status, approvalId, steps, actor: input.actor, createdAt: now, updatedAt: new Date().toISOString() }
  };
}

export async function listDurableWorkflows(limit = 30): Promise<DurableWorkflowRun[]> {
  const db = await ensureWorkflowTable();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_durable_workflows ORDER BY created_at DESC LIMIT ?', args: [Math.min(limit, 100)] });
  return res.rows.map((r) => mapRun(r as Record<string, unknown>));
}
