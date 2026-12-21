import type { PageServerLoad } from './$types';
import { search } from '$lib/search';
import { readReceipts } from '$lib/server/store';

/** Results of the navbar search bar: pages, Help answers and the payer's own receipts. */
export const load: PageServerLoad = async ({ url, cookies, locals, setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store' });
  return { results: search(url.searchParams.get('q') ?? '', await readReceipts(cookies, locals.user)) };
};
