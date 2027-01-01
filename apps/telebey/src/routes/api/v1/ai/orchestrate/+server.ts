import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import {
  orchestrateMultiAgentTask,
  type CompanyAgentId,
  type MultiAgentPipelineName
} from '$lib/server/ai/orchestrator';
import { canLocals } from '$lib/server/core/rbac';

/** POST /api/v1/ai/orchestrate — Runs a structured multi-agent workflow with loop, disable, and Level 3 approval guards. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'ai:command') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires ai:command permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    pipeline?: MultiAgentPipelineName;
    agentSequence?: CompanyAgentId[];
    prompt?: string;
    contextRef?: string;
  };
  if (!body.prompt || !body.prompt.trim()) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'prompt is required.');
  }

  try {
    const result = await orchestrateMultiAgentTask({
      pipeline: body.pipeline,
      agentSequence: body.agentSequence,
      prompt: body.prompt,
      contextRef: body.contextRef,
      actor: event.locals.admin?.name || event.locals.admin?.id || 'admin'
    });
    return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Orchestration failed.';
    if (msg.includes('AI_PRIVILEGE_ESCALATION_BLOCKED')) {
      return v1Error(event, 403, 'AI_PRIVILEGE_ESCALATION_BLOCKED', msg);
    }
    if (msg.includes('AGENT_LOOP_PREVENTED')) {
      return v1Error(event, 400, 'AGENT_LOOP_PREVENTED', msg);
    }
    if (msg.includes('AGENT_DISABLED')) {
      return v1Error(event, 409, 'AGENT_DISABLED', msg);
    }
    return v1Error(event, 400, 'ORCHESTRATION_ERROR', msg);
  }
};
