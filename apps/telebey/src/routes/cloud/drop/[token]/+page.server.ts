import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getWirelessSessionByToken } from '$lib/server/cloudDropbox';

export const load: PageServerLoad = async ({ params, setHeaders }) => {
  // The address is the key. It shouldn't end up in lists of other sites or in a search engine.
  setHeaders({ 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'no-store' });
  const phone = await getWirelessSessionByToken(params.token);
  if (!phone) error(404, 'Open Telebey Cloud on the other screen, choose “From your phone” and scan the new code.');
  return { token: params.token, phone };
};
