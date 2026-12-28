import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appBankAccount } from '$lib/server/appBank';
import { privateHeaders, requireAppUser } from '$lib/server/appLogin';

/** Details and activity of one account, newest first. */
export const GET: RequestHandler = async ({ request, url, params }) => {
  const user = await requireAppUser(request);
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) throw error(404, 'Account not found.');
  const page = Math.min(1000, Math.max(1, Math.trunc(Number(url.searchParams.get('page'))) || 1));
  return json(await appBankAccount(user, url.searchParams.get('customer'), params.id, page), { headers: privateHeaders });
};
