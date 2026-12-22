import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { countUnread } from '$lib/server/accountStore';
import { requireProfile } from '$lib/server/session';

export const GET: RequestHandler = async ({ locals }) =>
  json({ unread: await countUnread((await requireProfile(locals)).id) }, { headers: { 'cache-control': 'no-store' } });
