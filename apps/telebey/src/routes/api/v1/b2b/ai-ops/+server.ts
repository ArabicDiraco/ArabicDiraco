import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { runAiB2bOperations, type B2bAiTask } from '$lib/server/b2b/aiB2bOps';
import { canLocals } from '$lib/server/core/rbac';

/** POST /api/v1/b2b/ai-ops — AI-Powered B2B Business Operations Assistant (Read-only, zero balance/approval mutations). */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'billing:read_all')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires Admin or Finance role.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    task?: B2bAiTask;
    marketCode?: string;
  };

  const result = await runAiB2bOperations({
    task: body.task ?? 'sales_and_reseller_report',
    marketCode: body.marketCode ?? 'SA',
    actor: event.locals.admin?.name || event.locals.admin?.id || 'admin'
  });

  return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
};
