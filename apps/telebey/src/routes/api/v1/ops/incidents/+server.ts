import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  createOpsIncident,
  listOpsIncidents,
  opsIncidentSummary,
  updateOpsIncident,
  type IncidentRecoveryStatus,
  type IncidentSeverity
} from '$lib/server/ops/incidentEngine';

/** GET /api/v1/ops/incidents — Centralized P0–P3 operational incident list & summary. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:audit') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Administrator or technical operator role required.');
  }
  const onlyActive = event.url.searchParams.get('active') === '1';
  const [summary, items] = await Promise.all([opsIncidentSummary(), listOpsIncidents({ onlyActive, limit: 100 })]);
  return v1Ok(event, { ...summary, incidents: items }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/ops/incidents — Create a new P0–P3 incident or append a resolution history update. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:audit') && !canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:audit or system:config permission.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'create' | 'update';
    incidentId?: string;
    affectedComponent?: string;
    severity?: IncidentSeverity;
    title?: string;
    errorDescription?: string;
    rootCauseAnalysis?: string;
    impactAssessment?: string;
    recommendedAction?: string;
    recoveryStatus?: IncidentRecoveryStatus;
    note?: string;
  };

  const actor = event.locals.admin?.name || event.locals.admin?.id || 'admin';

  if (body.action === 'update' && body.incidentId) {
    const updated = await updateOpsIncident(body.incidentId, {
      recoveryStatus: body.recoveryStatus,
      rootCauseAnalysis: body.rootCauseAnalysis,
      recommendedAction: body.recommendedAction,
      note: body.note || `Updated status to ${body.recoveryStatus ?? 'investigating'}`,
      actor
    });
    if (!updated) return v1Error(event, 404, 'INCIDENT_NOT_FOUND', `Incident "${body.incidentId}" not found.`);
    return v1Ok(event, { incident: updated }, 200, { 'cache-control': 'private, no-store' });
  }

  if (!body.affectedComponent || !body.title || !body.errorDescription) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'affectedComponent, title, and errorDescription are required.');
  }

  const created = await createOpsIncident({
    affectedComponent: body.affectedComponent,
    severity: body.severity ?? 'P2',
    title: body.title,
    errorDescription: body.errorDescription,
    rootCauseAnalysis: body.rootCauseAnalysis,
    impactAssessment: body.impactAssessment,
    recommendedAction: body.recommendedAction,
    recoveryStatus: body.recoveryStatus,
    actor
  });

  return v1Ok(event, { incident: created }, 201, { 'cache-control': 'private, no-store' });
};
