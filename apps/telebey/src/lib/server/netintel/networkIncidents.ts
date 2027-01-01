import { randomUUID } from 'node:crypto';
import { recordGovernanceAudit } from '../superadmin/governance';
import { ensureNetIntelTables, listTelemetrySamples, scrubNetworkSecrets } from './telemetryAndScoring';

/**
 * Centralized Telecom Network Incident Management & Post-Incident Reports (Next Level 14 — Section 6).
 */

export type NetworkIncidentCategory =
  | 'provider_outage'
  | 'roaming_failure'
  | 'esim_provisioning_failure'
  | 'sim_activation_failure'
  | 'data_degradation'
  | 'sms_delivery_failure'
  | 'voice_connectivity_issue'
  | 'api_outage'
  | 'security_incident'
  | 'billing_integration_issue';

export interface NetworkIncidentRecord {
  id: string;
  category: NetworkIncidentCategory;
  severity: 'P0' | 'P1' | 'P2' | 'P3';
  title: string;
  affectedProviders: string[];
  affectedCountries: string[];
  affectedServices: string[];
  detectionSource: string;
  status: 'open' | 'investigating' | 'mitigated' | 'resolved';
  owner: string;
  customerImpact: string;
  rootCause: string;
  resolution: string;
  timeline: Array<{ at: string; actor: string; status: string; note: string }>;
  startedAt: string;
  updatedAt: string;
}

function mapIncident(r: Record<string, unknown>): NetworkIncidentRecord {
  return {
    id: String(r.id),
    category: String(r.category) as NetworkIncidentCategory,
    severity: String(r.severity) as NetworkIncidentRecord['severity'],
    title: String(r.title),
    affectedProviders: JSON.parse(String(r.affected_providers_json ?? '[]')) as string[],
    affectedCountries: JSON.parse(String(r.affected_countries_json ?? '[]')) as string[],
    affectedServices: JSON.parse(String(r.affected_services_json ?? '[]')) as string[],
    detectionSource: String(r.detection_source),
    status: String(r.status) as NetworkIncidentRecord['status'],
    owner: String(r.owner),
    customerImpact: String(r.customer_impact ?? ''),
    rootCause: String(r.root_cause ?? ''),
    resolution: String(r.resolution ?? ''),
    timeline: JSON.parse(String(r.timeline_json ?? '[]')) as NetworkIncidentRecord['timeline'],
    startedAt: String(r.started_at),
    updatedAt: String(r.updated_at)
  };
}

export async function createNetworkIncident(input: {
  category: NetworkIncidentCategory;
  severity: 'P0' | 'P1' | 'P2' | 'P3';
  title: string;
  affectedProviders: string[];
  affectedCountries: string[];
  affectedServices?: string[];
  detectionSource?: string;
  owner?: string;
  customerImpact?: string;
  actor: string;
}): Promise<NetworkIncidentRecord> {
  const db = await ensureNetIntelTables();
  const id = `ninc_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const timeline = [
    {
      at: now,
      actor: input.actor,
      status: 'open',
      note: scrubNetworkSecrets(`Incident opened via ${input.detectionSource || 'noc_operator'}.`)
    }
  ];

  await db.execute({
    sql: `INSERT INTO telebey_net_incidents
      (id, category, severity, title, affected_providers_json, affected_countries_json, affected_services_json, detection_source, status, owner, customer_impact, root_cause, resolution, timeline_json, started_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, '', '', ?, ?, ?)`,
    args: [
      id,
      input.category,
      input.severity,
      scrubNetworkSecrets(input.title.trim()).slice(0, 200),
      JSON.stringify(input.affectedProviders.map((p) => p.toLowerCase().trim())),
      JSON.stringify(input.affectedCountries.map((c) => c.toUpperCase().trim())),
      JSON.stringify(input.affectedServices?.length ? input.affectedServices : ['esim', 'mobile_data']),
      (input.detectionSource ?? 'noc_monitor').slice(0, 80),
      (input.owner ?? 'noc-oncall').slice(0, 80),
      scrubNetworkSecrets(input.customerImpact ?? '').slice(0, 400),
      JSON.stringify(timeline),
      now,
      now
    ]
  });

  await recordGovernanceAudit({
    actorIdentity: input.actor,
    actorType: 'human_admin',
    action: 'netintel.incident.created',
    affectedResource: `ninc:${id}`,
    newValue: `${input.severity} ${input.category}: ${input.title.slice(0, 100)}`,
    result: 'success'
  });

  return (await getNetworkIncident(id))!;
}

export async function updateNetworkIncident(input: {
  incidentId: string;
  status?: NetworkIncidentRecord['status'];
  owner?: string;
  rootCause?: string;
  resolution?: string;
  note?: string;
  actor: string;
}): Promise<NetworkIncidentRecord> {
  const db = await ensureNetIntelTables();
  const prev = await getNetworkIncident(input.incidentId);
  if (!prev) throw new Error(`Network incident "${input.incidentId}" not found.`);

  const nextStatus = input.status ?? prev.status;
  const nextOwner = input.owner?.trim() || prev.owner;
  const nextRootCause = input.rootCause !== undefined ? scrubNetworkSecrets(input.rootCause).slice(0, 500) : prev.rootCause;
  const nextResolution = input.resolution !== undefined ? scrubNetworkSecrets(input.resolution).slice(0, 500) : prev.resolution;
  const now = new Date().toISOString();
  const timeline = [
    ...prev.timeline,
    {
      at: now,
      actor: input.actor,
      status: nextStatus,
      note: scrubNetworkSecrets(input.note || `Updated status to ${nextStatus}`).slice(0, 300)
    }
  ];

  await db.execute({
    sql: `UPDATE telebey_net_incidents
      SET status = ?, owner = ?, root_cause = ?, resolution = ?, timeline_json = ?, updated_at = ?
      WHERE id = ?`,
    args: [nextStatus, nextOwner, nextRootCause, nextResolution, JSON.stringify(timeline), now, prev.id]
  });

  return (await getNetworkIncident(prev.id))!;
}

export async function getNetworkIncident(id: string): Promise<NetworkIncidentRecord | null> {
  const db = await ensureNetIntelTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_net_incidents WHERE id = ?', args: [id] });
  return res.rows[0] ? mapIncident(res.rows[0] as Record<string, unknown>) : null;
}

export async function listNetworkIncidents(limit = 50): Promise<NetworkIncidentRecord[]> {
  const db = await ensureNetIntelTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_net_incidents ORDER BY started_at DESC LIMIT ?', args: [Math.min(limit, 200)] });
  return res.rows.map((r) => mapIncident(r as Record<string, unknown>));
}

export async function generatePostIncidentReport(incidentId: string) {
  const inc = await getNetworkIncident(incidentId);
  if (!inc) throw new Error('Incident not found.');
  const correlatedTelemetry = await listTelemetrySamples({
    providerId: inc.affectedProviders[0] || null,
    country: inc.affectedCountries[0] || null,
    limit: 20
  });

  return {
    incidentId: inc.id,
    severity: inc.severity,
    category: inc.category,
    title: inc.title,
    status: inc.status,
    startedAt: inc.startedAt,
    updatedAt: inc.updatedAt,
    affectedProviders: inc.affectedProviders,
    affectedCountries: inc.affectedCountries,
    customerImpact: inc.customerImpact || 'Under assessment',
    rootCause: inc.rootCause || 'Pending root cause confirmation',
    resolution: inc.resolution || 'Ongoing mitigation',
    correlatedTelemetryCount: correlatedTelemetry.length,
    timeline: inc.timeline
  };
}
