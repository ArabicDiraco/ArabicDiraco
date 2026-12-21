import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bank, BankError, currentCustomer } from '$lib/server/bank';

/**
 * Downloads the statement of one of the payer's accounts for one month as a CSV file:
 * /dashboard/statement?account=<id>&month=2026-12. The current month runs up to today.
 */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
  if (!locals.user) error(401, 'Sign in first.');
  const account = url.searchParams.get('account') ?? '';
  const month = url.searchParams.get('month') ?? '';
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!account || !m || +m[2] < 1 || +m[2] > 12) error(400, 'Choose an account and a month.');
  const from = `${m[1]}-${m[2]}-01`;
  const last = new Date(Date.UTC(+m[1], +m[2], 0));
  const today = new Date();
  const end = last.getTime() > today.getTime() ? today : last;
  const to = end.toISOString().slice(0, 10);
  if (from > to) error(400, 'That month hasn’t started yet.');
  try {
    const c = await currentCustomer(locals.user, cookies);
    if (!c) error(404, 'Open your Diraco account first.');
    const csv = await bank.statementCsv(locals.user, c.reference, account, from, to);
    return new Response(csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="diraco-pay-statement-${month}.csv"`,
        'cache-control': 'private, no-store'
      }
    });
  } catch (e) {
    if (e instanceof BankError) error(e.status === 404 ? 404 : e.status >= 500 ? 503 : 400, e.message);
    throw e;
  }
};
