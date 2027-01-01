import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { runAiTelecomAssistant, type AssistantQueryType } from '$lib/server/global/aiTelecomAssistant';

/** POST /api/v1/ops/ai-assistant — Permission-aware AI Telecom Operations Assistant (read-only + PII masked). */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'system:audit')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:metrics or system:audit permission.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    queryType?: AssistantQueryType;
    question?: string;
  };

  const result = await runAiTelecomAssistant({
    queryType: body.queryType ?? 'executive_report',
    question: body.question,
    actor: event.locals.admin?.name || event.locals.admin?.id || 'admin'
  });

  return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
};
