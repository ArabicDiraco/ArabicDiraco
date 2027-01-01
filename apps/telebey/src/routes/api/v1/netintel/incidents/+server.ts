import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  createNetworkIncident,
  generatePostIncidentReport,
  listNetworkIncidents,
  updateNetworkIncident,
  type NetworkIncidentCategory,
  type NetworkIncidentRecord
} from '$lib/server/netintel/networkIncidents';

/** GET /api/v1/netintel/incidents — List network incidents or generate post-incident report (?reportFor=<id>). */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'providers:read')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires NOC/Admin permission.');
  }
  const reportFor = event.url.searchParams.get('reportFor');
  if (reportFor) {
    try {
      const report = await generatePostIncidentReport(reportFor);
      return v1Ok(event, { report }, 200, { 'cache-control': 'private, no-store' });
    } catch (err) {
      return v1Error(event, 404, 'INCIDENT_NOT_FOUND', err instanceof Error ? err.message : 'Incident not found.');
    }
  }
  const incidents = await listNetworkIncidents(50);
  return v1Ok(event, { count: incidents.length, incidents }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/netintel/incidents — Create or update a telecom network incident with timeline & root cause. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'providers:manage')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires NOC/Admin incident permission.');
  }
  const actor = event.locals.admin?.name || event.locals.admin?.id || 'noc_admin';
  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'create' | 'update';
    incidentId?: string;
    category?: NetworkIncidentCategory;
    severity?: 'P0' | 'P1' | 'P2' | 'P3';
    title?: string;
    affectedProviders?: string[];
    affectedCountries?: string[];
    affectedServices?: string[];
    detectionSource?: string;
    owner?: string;
    customerImpact?: string;
    status?: NetworkIncidentRecord['status'];
    rootCause?: string;
    resolution?: string;
    note?: string;
  };

  try {
    if (body.action === 'update') {
      if (!body.incidentId) return v1Error(event, 400, 'VALIDATION_ERROR', 'incidentId is required.');
      const incident = await updateNetworkIncident({
        incidentId: body.incidentId,
        status: body.status,
        owner: body.owner,
        rootCause: body.rootCause,
        resolution: body.resolution,
        note: body.note,
        actor
      });
      return v1Ok(event, { incident }, 200, { 'cache-control': 'private, no-store' });
    }

    if (!body.category || !body.severity || !body.title || !body.affectedProviders?.length || !body.affectedCountries?.length) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'category, severity, title, affectedProviders, and affectedCountries are required.');
    }
    const incident = await createNetworkIncident({
      category: body.category,
      severity: body.severity,
      title: body.title,
      affectedProviders: body.affectedProviders,
      affectedCountries: body.affectedCountries,
      affectedServices: body.affectedServices,
      detectionSource: body.detectionSource,
      owner: body.owner,
      customerImpact: body.customerImpact,
      actor
    });
    return v1Ok(event, { incident }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'INCIDENT_ERROR', err instanceof Error ? err.message : 'Incident operation failed.');
  }
};
