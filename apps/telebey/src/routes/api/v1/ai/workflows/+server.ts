import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import {
  listDurableWorkflows,
  runDurableWorkflow,
  type DurableWorkflowType
} from '$lib/server/ai/workflowAutomation';
import { canLocals } from '$lib/server/core/rbac';

/** GET /api/v1/ai/workflows — Lists durable business workflow executions and step checkpoints. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'ai:agents_read') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires ai:agents_read permission.');
  }
  const limit = Number(event.url.searchParams.get('limit') ?? '30') || 30;
  const workflows = await listDurableWorkflows(limit);
  return v1Ok(event, { count: workflows.length, workflows }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/ai/workflows — Executes an idempotent Temporal-compatible durable business workflow. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'ai:command') && !canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires ai:command or system:config permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    workflowType?: DurableWorkflowType;
    idempotencyKey?: string;
    context?: Record<string, unknown>;
  };
  const headerIdem = event.request.headers.get('idempotency-key')?.trim() ?? '';
  const idempotencyKey = headerIdem || body.idempotencyKey?.trim() || '';

  if (!body.workflowType || idempotencyKey.length < 6) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'workflowType and Idempotency-Key (>= 6 chars) are required.');
  }

  try {
    const result = await runDurableWorkflow({
      workflowType: body.workflowType,
      idempotencyKey,
      context: body.context,
      actor: event.locals.admin?.name || event.locals.admin?.id || 'admin'
    });
    return v1Ok(event, result, result.replayed ? 200 : 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'WORKFLOW_ERROR', err instanceof Error ? err.message : 'Workflow failed.');
  }
};
