import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appUser, privateHeaders, requireAppUser } from '$lib/server/appLogin';

export const GET: RequestHandler = async ({ request }) =>
  json({ user: appUser(await requireAppUser(request)) }, { headers: privateHeaders });
