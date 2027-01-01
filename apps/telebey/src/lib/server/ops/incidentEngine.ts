import { randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';
import { notifyUrgentIncident } from '../slack/client';

/**
 * Centralized Infrastructure Incident Management Engine (Next Level 03 — Section 10).
 * Tracks P0–P3 operational incidents with root cause, impact, remediation, and full resolution history.
 */

export type IncidentSeverity = 'P0' | 'P1' | 'P2' | 'P3';
export type IncidentRecoveryStatus = 'open' | 'investigating' | 'mitigated' | 'awaiting_approval' | 'resolved';

export interface ResolutionEntry {
  at: string;
  actor: string;
  status: IncidentRecoveryStatus;
  note: string;
}

export interface OpsIncident {
  id: string;
  timestamp: string;
  affectedComponent: string;
  severity: IncidentSeverity;
  title: string;
  errorDescription: string;
  rootCauseAnalysis: string;
  impactAssessment: string;
  recommendedAction: string;
  recoveryStatus: IncidentRecoveryStatus;
  resolutionHistory: ResolutionEntry[];
  updatedAt: string;
}

let ready: Promise<unknown> | null = null;

async function ensureOpsIncidentTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_ops_incidents (
          id TEXT PRIMARY KEY,
          timestamp TEXT NOT NULL,
          affected_component TEXT NOT NULL,
          severity TEXT NOT NULL,
          title TEXT NOT NULL,
          error_description TEXT NOT NULL,
          root_cause_analysis TEXT NOT NULL DEFAULT '',
          impact_assessment TEXT NOT NULL DEFAULT '',
          recommended_action TEXT NOT NULL DEFAULT '',
          recovery_status TEXT NOT NULL DEFAULT 'open',
          resolution_history TEXT NOT NULL DEFAULT '[]',
          updated_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_ops_incidents_status ON telebey_ops_incidents (recovery_status, severity, timestamp DESC)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_ops_incidents_component ON telebey_ops_incidents (affected_component, timestamp DESC)'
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

function mapRow(r: Record<string, unknown>): OpsIncident {
  let history: ResolutionEntry[] = [];
  try {
    history = JSON.parse(String(r.resolution_history ?? '[]')) as ResolutionEntry[];
  } catch {
    history = [];
  }
  return {
    id: String(r.id),
    timestamp: String(r.timestamp),
    affectedComponent: String(r.affected_component),
    severity: String(r.severity) as IncidentSeverity,
    title: String(r.title),
    errorDescription: String(r.error_description),
    rootCauseAnalysis: String(r.root_cause_analysis ?? ''),
    impactAssessment: String(r.impact_assessment ?? ''),
    recommendedAction: String(r.recommended_action ?? ''),
    recoveryStatus: String(r.recovery_status) as IncidentRecoveryStatus,
    resolutionHistory: history,
    updatedAt: String(r.updated_at)
  };
}

export async function createOpsIncident(input: {
  affectedComponent: string;
  severity: IncidentSeverity;
  title: string;
  errorDescription: string;
  rootCauseAnalysis?: string;
  impactAssessment?: string;
  recommendedAction?: string;
  recoveryStatus?: IncidentRecoveryStatus;
  actor?: string;
  notify?: boolean;
}): Promise<OpsIncident> {
  const db = await ensureOpsIncidentTable();
  const now = new Date().toISOString();
  const id = `INC-${now.slice(0, 10).replace(/-/g, '')}-${randomUUID().slice(0, 6).toUpperCase()}`;
  const status: IncidentRecoveryStatus = input.recoveryStatus ?? 'open';
  const history: ResolutionEntry[] = [
    {
      at: now,
      actor: input.actor ?? 'autonomous-ops',
      status,
      note: `Incident opened (${input.severity}): ${input.title}`
    }
  ];

  await db.execute({
    sql: `INSERT INTO telebey_ops_incidents
      (id, timestamp, affected_component, severity, title, error_description, root_cause_analysis, impact_assessment, recommended_action, recovery_status, resolution_history, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      now,
      input.affectedComponent,
      input.severity,
      input.title.slice(0, 200),
      input.errorDescription.slice(0, 2000),
      (input.rootCauseAnalysis ?? 'Pending investigation').slice(0, 2000),
      (input.impactAssessment ?? 'Assessing customer and service impact').slice(0, 1000),
      (input.recommendedAction ?? 'Review telemetry and execute approved runbook').slice(0, 1000),
      status,
      JSON.stringify(history),
      now
    ]
  });

  if ((input.severity === 'P0' || input.severity === 'P1') && input.notify !== false) {
    void notifyUrgentIncident({
      title: `[${input.severity}] ${id} — ${input.affectedComponent}: ${input.title}`,
      source: `autonomous-ops:${input.affectedComponent}`,
      referenceId: id,
      detail: `${input.errorDescription} | Action: ${input.recommendedAction ?? 'Review in Ops Control Center'}`
    }).catch(() => undefined);
  }

  return {
    id,
    timestamp: now,
    affectedComponent: input.affectedComponent,
    severity: input.severity,
    title: input.title,
    errorDescription: input.errorDescription,
    rootCauseAnalysis: input.rootCauseAnalysis ?? 'Pending investigation',
    impactAssessment: input.impactAssessment ?? 'Assessing customer and service impact',
    recommendedAction: input.recommendedAction ?? 'Review telemetry and execute approved runbook',
    recoveryStatus: status,
    resolutionHistory: history,
    updatedAt: now
  };
}

export async function updateOpsIncident(
  id: string,
  patch: {
    recoveryStatus?: IncidentRecoveryStatus;
    rootCauseAnalysis?: string;
    recommendedAction?: string;
    note: string;
    actor: string;
  }
): Promise<OpsIncident | null> {
  const db = await ensureOpsIncidentTable();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_ops_incidents WHERE id = ?', args: [id] });
  if (!res.rows[0]) return null;
  const current = mapRow(res.rows[0] as Record<string, unknown>);
  const now = new Date().toISOString();
  const nextStatus = patch.recoveryStatus ?? current.recoveryStatus;
  const history = [
    ...current.resolutionHistory,
    { at: now, actor: patch.actor, status: nextStatus, note: patch.note.slice(0, 500) }
  ].slice(-50);

  await db.execute({
    sql: `UPDATE telebey_ops_incidents
      SET recovery_status = ?, root_cause_analysis = ?, recommended_action = ?, resolution_history = ?, updated_at = ?
      WHERE id = ?`,
    args: [
      nextStatus,
      (patch.rootCauseAnalysis ?? current.rootCauseAnalysis).slice(0, 2000),
      (patch.recommendedAction ?? current.recommendedAction).slice(0, 1000),
      JSON.stringify(history),
      now,
      id
    ]
  });

  return {
    ...current,
    recoveryStatus: nextStatus,
    rootCauseAnalysis: patch.rootCauseAnalysis ?? current.rootCauseAnalysis,
    recommendedAction: patch.recommendedAction ?? current.recommendedAction,
    resolutionHistory: history,
    updatedAt: now
  };
}

export async function listOpsIncidents(opts: { onlyActive?: boolean; limit?: number } = {}): Promise<OpsIncident[]> {
  const db = await ensureOpsIncidentTable();
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const sql = opts.onlyActive
    ? "SELECT * FROM telebey_ops_incidents WHERE recovery_status != 'resolved' ORDER BY timestamp DESC LIMIT ?"
    : 'SELECT * FROM telebey_ops_incidents ORDER BY timestamp DESC LIMIT ?';
  const res = await db.execute({ sql, args: [limit] });
  return res.rows.map((r) => mapRow(r as Record<string, unknown>));
}

export async function opsIncidentSummary() {
  const db = await ensureOpsIncidentTable();
  const bySeverityRes = await db.execute(
    "SELECT severity, COUNT(*) AS c FROM telebey_ops_incidents WHERE recovery_status != 'resolved' GROUP BY severity"
  );
  const byStatusRes = await db.execute('SELECT recovery_status, COUNT(*) AS c FROM telebey_ops_incidents GROUP BY recovery_status');

  const activeBySeverity: Record<IncidentSeverity, number> = { P0: 0, P1: 0, P2: 0, P3: 0 };
  for (const r of bySeverityRes.rows) {
    const sev = String(r.severity) as IncidentSeverity;
    if (sev in activeBySeverity) activeBySeverity[sev] = Number(r.c);
  }
  const byStatus: Record<string, number> = { open: 0, investigating: 0, mitigated: 0, awaiting_approval: 0, resolved: 0 };
  for (const r of byStatusRes.rows) {
    byStatus[String(r.recovery_status)] = Number(r.c);
  }

  const activeTotal = activeBySeverity.P0 + activeBySeverity.P1 + activeBySeverity.P2 + activeBySeverity.P3;
  const recent = await listOpsIncidents({ limit: 15 });
  return { activeTotal, activeBySeverity, byStatus, recent };
}
