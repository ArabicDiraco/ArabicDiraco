import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getPublicFileRequest } from '$lib/server/cloudDropbox';
import { requestCookie } from '$lib/server/cloudDoor';

export const load: PageServerLoad = async ({ params, cookies, setHeaders }) => {
  setHeaders({ 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'no-store' });
  const request = await getPublicFileRequest(params.hash, cookies.get(requestCookie(params.hash)));
  if (!request) error(404, 'It may have ended, or the address is wrong. Ask for a new link.');
  if (request.state === 'ended') error(410, request.reason);
  return { hash: params.hash, request };
};
