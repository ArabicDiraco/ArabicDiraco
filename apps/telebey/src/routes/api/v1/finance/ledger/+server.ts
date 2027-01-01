import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  getTrialBalance,
  listRecentJournals,
  postDoubleEntryJournal,
  type JournalLineInput
} from '$lib/server/finance/doubleEntryLedger';

/** GET /api/v1/finance/ledger — Multi-currency trial balance & immutable double-entry journals. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'billing:read_all') && !canLocals(event.locals, 'system:audit')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Finance or Audit role required.');
  }
  const [trialBalance, journals] = await Promise.all([getTrialBalance(), listRecentJournals({ limit: 50 })]);
  return v1Ok(event, { trialBalance, count: journals.length, journals }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/finance/ledger — Post a balanced double-entry journal (rejects any unbalanced entry). */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'finance:approve') && !canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires finance:approve permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    referenceId?: string;
    referenceType?: string;
    currency?: string;
    description?: string;
    lines?: JournalLineInput[];
  };
  if (!body.referenceId || !body.referenceType || !Array.isArray(body.lines)) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'referenceId, referenceType, and lines[] are required.');
  }
  try {
    const journal = await postDoubleEntryJournal({
      referenceId: body.referenceId,
      referenceType: body.referenceType,
      currency: body.currency ?? 'SAR',
      description: body.description ?? 'Manual approved journal entry',
      actor: event.locals.admin?.name || event.locals.admin?.id || 'finance',
      lines: body.lines
    });
    return v1Ok(event, { journal }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'UNBALANCED_JOURNAL', err instanceof Error ? err.message : 'Journal rejected.');
  }
};
