import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { runCustomerAiAssistant } from '$lib/server/customer/aiCustomerAssistant';

/** POST /api/v1/customer/ai-assistant — Customer-isolated AI Assistant with mandatory purchase/financial confirmation gate. */
export const POST: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const body = (await event.request.json().catch(() => ({}))) as {
    message?: string;
    marketCode?: string;
    lang?: string;
  };
  if (!body.message?.trim()) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'message is required.');
  }

  try {
    const data = await runCustomerAiAssistant({
      user,
      message: body.message,
      marketCode: body.marketCode,
      lang: body.lang
    });
    return v1Ok(event, data, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Assistant error.';
    if (msg.includes('CROSS_CUSTOMER_ACCESS_BLOCKED')) {
      return v1Error(event, 403, 'CROSS_CUSTOMER_ACCESS_BLOCKED', msg);
    }
    return v1Error(event, 400, 'ASSISTANT_ERROR', msg);
  }
};
