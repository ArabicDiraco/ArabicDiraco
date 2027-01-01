import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getPublicShare } from '$lib/server/cloudStore';
import { linkCookie } from '$lib/server/cloudDoor';

export const load: PageServerLoad = async ({ params, cookies, url, setHeaders }) => {
  setHeaders({ 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'no-store' });
  const token = params.hash;
  const unlock = cookies.get(linkCookie(token));
  // A folder inside that is gone brings you back to the top, not to a page that says the whole link is gone.
  const shared = (await getPublicShare(token, unlock, url.searchParams.get('folder'))) ?? (await getPublicShare(token, unlock));
  if (!shared) error(404, 'It may have ended, or the address is wrong. Ask for a new link.');
  if (shared.state === 'ended') error(410, shared.reason);
  return { token, shared };
};
