import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { findReceipt } from '$lib/server/store';

/** Step 3: the receipt of one payment. */
export const load: PageServerLoad = async ({ cookies, locals, params, url, setHeaders }) => {
  const receipt = await findReceipt(cookies, locals.user, params.id);
  if (!receipt) error(404, 'Receipt not found');
  setHeaders({ 'cache-control': 'no-store' });
  return { receipt, isNew: url.searchParams.get('new') === '1' };
};
