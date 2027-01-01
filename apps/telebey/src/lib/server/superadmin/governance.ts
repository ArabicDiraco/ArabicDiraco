import { createHash, randomUUID } from 'node:crypto';
import { assertNotAiPrivilegeEscalation } from '../core/rbac';
import { getDb } from '../telebeyStore';

/**
 * Centralized Super Admin Audit, Governance Approval Queue & Notification Center
 * (Next Level 08 — Sections 10, 11 & 13).
 *
 * - Tamper-evident hash-chained audit trail (`telebey_governance_audit`)
 * - Sensitive-operation human approval workflow (`telebey_approval_requests`)
 * - Priority-routed centralized notification center (`telebey_admin_notifications`)
 */

export interface GovernanceAuditEntry {
  id: string;
  actorIdentity: string;
  actorType: 'human_admin' | 'ai_agent' | 'system';
  action: string;
  timestamp: string;
  affectedResource: string;
  previousValue: string;
  newValue: string;
  approvalRef: string;
  result: 'success' | 'denied' | 'pending_approval' | 'failed';
  prevHash: string;
  entryHash: string;
}

export interface ApprovalRequest {
  id: string;
  requestedBy: string;
  requesterType: 'human_admin' | 'ai_agent';
  category: 'financial' | 'telecom' | 'infrastructure' | 'security' | 'partner_kyb' | 'system_config';
  title: string;
  proposedAction: string;
  affectedResource: string;
  riskLevel: 'high' | 'critical';
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy: string;
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminNotification {
  id: string;
  priority: 'P0' | 'P1' | 'P2' | 'P3';
  category:
    | 'incident'
    | 'provider_outage'
    | 'payment_failure'
    | 'provisioning_failure'
    | 'security_alert'
    | 'capacity_warning'
    | 'deployment'
    | 'ai_recommendation'
    | 'financial_discrepancy';
  title: string;
  message: string;
  channels: ('dashboard' | 'email' | 'push' | 'slack')[];
  acknowledged: boolean;
  acknowledgedBy: string;
  createdAt: string;
}

let ready: Promise<unknown> | null = null;

async function ensureGovernanceTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_governance_audit (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          id TEXT NOT NULL UNIQUE,
          actor_identity TEXT NOT NULL,
          actor_type TEXT NOT NULL,
          action TEXT NOT NULL,
          timestamp TEXT NOT NULL,
          affected_resource TEXT NOT NULL,
          previous_value TEXT NOT NULL DEFAULT '',
          new_value TEXT NOT NULL DEFAULT '',
          approval_ref TEXT NOT NULL DEFAULT '',
          result TEXT NOT NULL,
          prev_hash TEXT NOT NULL,
          entry_hash TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_approval_requests (
          id TEXT PRIMARY KEY,
          requested_by TEXT NOT NULL,
          requester_type TEXT NOT NULL,
          category TEXT NOT NULL,
          title TEXT NOT NULL,
          proposed_action TEXT NOT NULL,
          affected_resource TEXT NOT NULL,
          risk_level TEXT NOT NULL DEFAULT 'high',
          status TEXT NOT NULL DEFAULT 'pending',
          reviewed_by TEXT NOT NULL DEFAULT '',
          review_note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_admin_notifications (
          id TEXT PRIMARY KEY,
          priority TEXT NOT NULL,
          category TEXT NOT NULL,
          title TEXT NOT NULL,
          message TEXT NOT NULL,
          channels_json TEXT NOT NULL,
          acknowledged INTEGER NOT NULL DEFAULT 0,
          acknowledged_by TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_gov_audit_time ON telebey_governance_audit (timestamp DESC)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_approvals_status ON telebey_approval_requests (status, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_admin_notif_ack ON telebey_admin_notifications (acknowledged, created_at DESC)'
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

function hashAuditPayload(parts: string[]): string {
  return createHash('sha256').update(parts.join('|')).digest('hex');
}

/** Appends a tamper-evident hash-chained audit entry. */
export async function recordGovernanceAudit(input: {
  actorIdentity: string;
  actorType: 'human_admin' | 'ai_agent' | 'system';
  action: string;
  affectedResource: string;
  previousValue?: string;
  newValue?: string;
  approvalRef?: string;
  result: GovernanceAuditEntry['result'];
}): Promise<GovernanceAuditEntry> {
  assertNotAiPrivilegeEscalation(input.actorType, input.action);
  const db = await ensureGovernanceTables();
  const lastRes = await db.execute('SELECT entry_hash FROM telebey_governance_audit ORDER BY seq DESC LIMIT 1');
  const prevHash = String(lastRes.rows[0]?.entry_hash ?? 'GENESIS');
  const id = `gov_${randomUUID().slice(0, 12)}`;
  const timestamp = new Date().toISOString();
  const previousValue = (input.previousValue ?? '').slice(0, 600);
  const newValue = (input.newValue ?? '').slice(0, 600);
  const approvalRef = (input.approvalRef ?? '').slice(0, 120);

  const entryHash = hashAuditPayload([
    prevHash,
    id,
    input.actorIdentity,
    input.actorType,
    input.action,
    timestamp,
    input.affectedResource,
    previousValue,
    newValue,
    approvalRef,
    input.result
  ]);

  await db.execute({
    sql: `INSERT INTO telebey_governance_audit
      (id, actor_identity, actor_type, action, timestamp, affected_resource, previous_value, new_value, approval_ref, result, prev_hash, entry_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      input.actorIdentity.slice(0, 120),
      input.actorType,
      input.action.slice(0, 120),
      timestamp,
      input.affectedResource.slice(0, 160),
      previousValue,
      newValue,
      approvalRef,
      input.result,
      prevHash,
      entryHash
    ]
  });

  return {
    id,
    actorIdentity: input.actorIdentity,
    actorType: input.actorType,
    action: input.action,
    timestamp,
    affectedResource: input.affectedResource,
    previousValue,
    newValue,
    approvalRef,
    result: input.result,
    prevHash,
    entryHash
  };
}

/** Verifies the entire governance audit hash chain to detect unauthorized tampering. */
export async function verifyGovernanceAuditChain() {
  const db = await ensureGovernanceTables();
  const res = await db.execute('SELECT * FROM telebey_governance_audit ORDER BY seq ASC');
  let expectedPrev = 'GENESIS';
  let brokenCount = 0;

  for (const r of res.rows) {
    const prev = String(r.prev_hash);
    const recomputed = hashAuditPayload([
      prev,
      String(r.id),
      String(r.actor_identity),
      String(r.actor_type),
      String(r.action),
      String(r.timestamp),
      String(r.affected_resource),
      String(r.previous_value ?? ''),
      String(r.new_value ?? ''),
      String(r.approval_ref ?? ''),
      String(r.result)
    ]);
    if (prev !== expectedPrev || recomputed !== String(r.entry_hash)) {
      brokenCount++;
    }
    expectedPrev = String(r.entry_hash);
  }

  return { totalEntries: res.rows.length, chainIntact: brokenCount === 0, brokenCount };
}

export async function listGovernanceAudit(limit = 50): Promise<GovernanceAuditEntry[]> {
  const db = await ensureGovernanceTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_governance_audit ORDER BY seq DESC LIMIT ?', args: [Math.min(limit, 200)] });
  return res.rows.map((r) => ({
    id: String(r.id),
    actorIdentity: String(r.actor_identity),
    actorType: String(r.actor_type) as GovernanceAuditEntry['actorType'],
    action: String(r.action),
    timestamp: String(r.timestamp),
    affectedResource: String(r.affected_resource),
    previousValue: String(r.previous_value ?? ''),
    newValue: String(r.new_value ?? ''),
    approvalRef: String(r.approval_ref ?? ''),
    result: String(r.result) as GovernanceAuditEntry['result'],
    prevHash: String(r.prev_hash),
    entryHash: String(r.entry_hash)
  }));
}

export async function createApprovalRequest(input: {
  requestedBy: string;
  requesterType: 'human_admin' | 'ai_agent';
  category: ApprovalRequest['category'];
  title: string;
  proposedAction: string;
  affectedResource: string;
  riskLevel?: 'high' | 'critical';
}): Promise<ApprovalRequest> {
  const db = await ensureGovernanceTables();
  const id = `APR-${randomUUID().slice(0, 8).toUpperCase()}`;
  const now = new Date().toISOString();
  const risk = input.riskLevel ?? 'high';

  await db.execute({
    sql: `INSERT INTO telebey_approval_requests
      (id, requested_by, requester_type, category, title, proposed_action, affected_resource, risk_level, status, reviewed_by, review_note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', '', ?, ?)`,
    args: [
      id,
      input.requestedBy.slice(0, 120),
      input.requesterType,
      input.category,
      input.title.slice(0, 200),
      input.proposedAction.slice(0, 400),
      input.affectedResource.slice(0, 160),
      risk,
      now,
      now
    ]
  });

  await createAdminNotification({
    priority: risk === 'critical' ? 'P0' : 'P1',
    category: 'ai_recommendation',
    title: `Approval Required (${id}): ${input.title}`,
    message: `Requested by ${input.requestedBy} (${input.requesterType}) on ${input.affectedResource}.`,
    channels: ['dashboard', 'slack']
  });

  return {
    id,
    requestedBy: input.requestedBy,
    requesterType: input.requesterType,
    category: input.category,
    title: input.title,
    proposedAction: input.proposedAction,
    affectedResource: input.affectedResource,
    riskLevel: risk,
    status: 'pending',
    reviewedBy: '',
    reviewNote: '',
    createdAt: now,
    updatedAt: now
  };
}

export async function decideApprovalRequest(input: {
  approvalId: string;
  decision: 'approved' | 'rejected';
  reviewer: string;
  note?: string;
}): Promise<ApprovalRequest | null> {
  const db = await ensureGovernanceTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_approval_requests WHERE id = ?', args: [input.approvalId] });
  if (!res.rows[0]) return null;
  const now = new Date().toISOString();

  await db.execute({
    sql: 'UPDATE telebey_approval_requests SET status = ?, reviewed_by = ?, review_note = ?, updated_at = ? WHERE id = ?',
    args: [input.decision, input.reviewer.slice(0, 120), (input.note ?? '').slice(0, 400), now, input.approvalId]
  });

  await recordGovernanceAudit({
    actorIdentity: input.reviewer,
    actorType: 'human_admin',
    action: `approval.${input.decision}`,
    affectedResource: String(res.rows[0].affected_resource),
    previousValue: String(res.rows[0].status),
    newValue: input.decision,
    approvalRef: input.approvalId,
    result: 'success'
  });

  const updated = (await db.execute({ sql: 'SELECT * FROM telebey_approval_requests WHERE id = ?', args: [input.approvalId] })).rows[0];
  return {
    id: String(updated.id),
    requestedBy: String(updated.requested_by),
    requesterType: String(updated.requester_type) as ApprovalRequest['requesterType'],
    category: String(updated.category) as ApprovalRequest['category'],
    title: String(updated.title),
    proposedAction: String(updated.proposed_action),
    affectedResource: String(updated.affected_resource),
    riskLevel: String(updated.risk_level) as 'high' | 'critical',
    status: String(updated.status) as ApprovalRequest['status'],
    reviewedBy: String(updated.reviewed_by ?? ''),
    reviewNote: String(updated.review_note ?? ''),
    createdAt: String(updated.created_at),
    updatedAt: String(updated.updated_at)
  };
}

export async function listApprovalRequests(limit = 50): Promise<ApprovalRequest[]> {
  const db = await ensureGovernanceTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_approval_requests ORDER BY created_at DESC LIMIT ?', args: [Math.min(limit, 100)] });
  return res.rows.map((r) => ({
    id: String(r.id),
    requestedBy: String(r.requested_by),
    requesterType: String(r.requester_type) as ApprovalRequest['requesterType'],
    category: String(r.category) as ApprovalRequest['category'],
    title: String(r.title),
    proposedAction: String(r.proposed_action),
    affectedResource: String(r.affected_resource),
    riskLevel: String(r.risk_level) as 'high' | 'critical',
    status: String(r.status) as ApprovalRequest['status'],
    reviewedBy: String(r.reviewed_by ?? ''),
    reviewNote: String(r.review_note ?? ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  }));
}

export async function createAdminNotification(input: {
  priority: AdminNotification['priority'];
  category: AdminNotification['category'];
  title: string;
  message: string;
  channels?: AdminNotification['channels'];
}): Promise<AdminNotification> {
  const db = await ensureGovernanceTables();
  const id = `ntf_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const channels: AdminNotification['channels'] = input.channels?.length ? input.channels : ['dashboard'];

  await db.execute({
    sql: `INSERT INTO telebey_admin_notifications (id, priority, category, title, message, channels_json, acknowledged, acknowledged_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, '', ?)`,
    args: [id, input.priority, input.category, input.title.slice(0, 200), input.message.slice(0, 1000), JSON.stringify(channels), now]
  });

  return { id, priority: input.priority, category: input.category, title: input.title, message: input.message, channels, acknowledged: false, acknowledgedBy: '', createdAt: now };
}

export async function acknowledgeAdminNotification(id: string, actor: string): Promise<boolean> {
  const db = await ensureGovernanceTables();
  const res = await db.execute({
    sql: 'UPDATE telebey_admin_notifications SET acknowledged = 1, acknowledged_by = ? WHERE id = ?',
    args: [actor.slice(0, 120), id]
  });
  return (res.rowsAffected ?? 0) > 0;
}

export async function listAdminNotifications(limit = 50): Promise<AdminNotification[]> {
  const db = await ensureGovernanceTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_admin_notifications ORDER BY created_at DESC LIMIT ?', args: [Math.min(limit, 100)] });
  return res.rows.map((r) => ({
    id: String(r.id),
    priority: String(r.priority) as AdminNotification['priority'],
    category: String(r.category) as AdminNotification['category'],
    title: String(r.title),
    message: String(r.message),
    channels: JSON.parse(String(r.channels_json ?? '["dashboard"]')) as AdminNotification['channels'],
    acknowledged: Boolean(r.acknowledged),
    acknowledgedBy: String(r.acknowledged_by ?? ''),
    createdAt: String(r.created_at)
  }));
}
