import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { orchestrateProviderSelection, type TelecomProductCategory } from '$lib/server/global/providerOrchestrator';

/** POST /api/v1/providers/orchestrate — Intelligent telecom provider selection with compatibility & active-tx guards. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'providers:read') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires providers:read or system:metrics permission.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    countryCode?: string;
    category?: TelecomProductCategory;
    activeTransactionId?: string;
    currentTransactionProvider?: string;
    commercialPriority?: 'balanced' | 'lowest_cost' | 'highest_reliability';
  };

  if (!body.countryCode || !body.category) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'countryCode and category are required.');
  }

  const result = await orchestrateProviderSelection({
    countryCode: body.countryCode,
    category: body.category,
    activeTransactionId: body.activeTransactionId,
    currentTransactionProvider: body.currentTransactionProvider,
    commercialPriority: body.commercialPriority
  });

  return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
};
