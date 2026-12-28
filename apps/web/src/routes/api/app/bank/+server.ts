import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appBank } from '$lib/server/appBank';
import { privateHeaders, requireAppUser } from '$lib/server/appLogin';

/** The person's Diraco Pay accounts, cards and payment links, to look at. `?customer=` picks a business. */
export const GET: RequestHandler = async ({ request, url }) =>
  json(await appBank(await requireAppUser(request), url.searchParams.get('customer')), { headers: privateHeaders });
