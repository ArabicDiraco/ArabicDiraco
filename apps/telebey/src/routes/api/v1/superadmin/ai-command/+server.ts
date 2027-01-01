import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  executeAiCommand,
  listAiAgentActivity,
  type SuperAdminAgentId
} from '$lib/server/superadmin/aiCommandCenter';

/** GET /api/v1/superadmin/ai-command — Lists all 8 specialized AI agents, permissions, usage stats, and activity logs. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'ai:agents_read') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires ai:agents_read permission.');
  }
  const data = await listAiAgentActivity(30);
  return v1Ok(event, data, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/superadmin/ai-command — Natural-language AI Command Interface across all 8 specialized agents. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'ai:command') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires ai:command permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    command?: string;
    agentId?: SuperAdminAgentId;
  };
  if (!body.command || !body.command.trim()) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'command is required.');
  }

  try {
    const result = await executeAiCommand({
      command: body.command,
      agentId: body.agentId,
      actor: event.locals.admin?.name || event.locals.admin?.id || 'admin'
    });
    return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI command refused.';
    const status = msg.includes('AI_PRIVILEGE_ESCALATION_BLOCKED') ? 403 : 400;
    return v1Error(event, status, status === 403 ? 'AI_PRIVILEGE_ESCALATION_BLOCKED' : 'AI_COMMAND_ERROR', msg);
  }
};
