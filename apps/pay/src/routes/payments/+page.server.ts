import type { PageServerLoad } from './$types';
import { readReceipts } from '$lib/server/store';

/** My payments: the payer's receipts (their DIRACO account's when signed in, and this browser's). */
export const load: PageServerLoad = async ({ cookies, locals, setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store' });
  return { receipts: await readReceipts(cookies, locals.user) };
};
