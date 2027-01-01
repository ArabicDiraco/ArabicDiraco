import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { type OpsActionType } from '$lib/server/ops/permissions';
import {
  executeControlledHealing,
  simulateStagingFault,
  type FaultSimulationScenario
} from '$lib/server/ops/selfHealing';

/**
 * POST /api/v1/ops/heal — Controlled Self-Healing & Staging Fault Simulation.
 * Strictly enforces LEVEL_1 / LEVEL_2 / LEVEL_3 permission rules.
 * LEVEL_3 actions are NEVER executed autonomously and return HTTP 409 HUMAN_APPROVAL_REQUIRED.
 */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:config') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires technical/admin permission for self-healing operations.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    mode?: 'heal' | 'simulate';
    action?: OpsActionType;
    target?: string;
    reason?: string;
    scenario?: FaultSimulationScenario;
  };

  const actor = event.locals.admin?.name || event.locals.admin?.id || 'admin';

  if (body.mode === 'simulate') {
    // Protect live production from accidental fault simulation
    const isProd = process.env.NODE_ENV === 'production' && process.env.ALLOW_OPS_SIMULATION !== '1';
    const isLocalHost = event.url.hostname === 'localhost' || event.url.hostname === '127.0.0.1';
    if (isProd && !isLocalHost) {
      return v1Error(event, 403, 'SIMULATION_DISABLED_IN_PRODUCTION', 'Fault simulation is restricted to staging or local test environments.');
    }
    if (!body.scenario) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'scenario is required when mode is "simulate".');
    }
    const sim = await simulateStagingFault(body.scenario, actor);
    return v1Ok(event, sim, 200, { 'cache-control': 'private, no-store' });
  }

  if (!body.action) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'action is required.');
  }

  // Autonomous endpoint ALWAYS sets humanApproved=false so Level 3 actions are strictly gated.
  const result = await executeControlledHealing({
    action: body.action,
    target: body.target,
    reason: body.reason,
    actor,
    humanApproved: false
  });

  if (result.requiresHumanApproval) {
    return v1Error(
      event,
      409,
      'HUMAN_APPROVAL_REQUIRED',
      `Action "${body.action}" requires LEVEL_3_HUMAN_APPROVAL before execution.`,
      {
        permissionLevel: result.permissionLevel,
        incidentId: result.incident?.id ?? null,
        actionRecordId: result.actionRecord.id
      }
    );
  }

  return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
};
