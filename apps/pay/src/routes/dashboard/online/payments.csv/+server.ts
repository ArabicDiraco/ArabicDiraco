import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { BankError, currentCustomer } from '$lib/server/bank';
import { diroAccount } from '$lib/server/diroAccount';

/** The account's DIRO payments as a CSV file. */
export const GET: RequestHandler = async ({ locals, cookies, url }) => {
  if (!locals.user) error(401, 'Sign in first.');
  const mode = url.searchParams.get('mode') === 'live' ? 'live' : 'test';
  try {
    const m = await currentCustomer(locals.user, cookies);
    if (!m) error(400, 'Open your Diraco account first.');
    const csv = await diroAccount.csv(locals.user, m.reference, mode);
    return new Response(csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="diro-payments-${mode}-${new Date().toISOString().slice(0, 10)}.csv"`,
        'cache-control': 'no-store'
      }
    });
  } catch (e) {
    if (e instanceof BankError) error(e.status >= 500 ? 503 : e.status, e.message);
    throw e;
  }
};
