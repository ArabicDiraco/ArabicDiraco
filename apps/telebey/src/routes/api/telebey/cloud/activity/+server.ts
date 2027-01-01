import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { no, SIGN_IN } from '$lib/server/cloudDoor';
import { listCloudActivity } from '$lib/server/cloudDropbox';

export const GET: RequestHandler = async ({ locals, url }) =>
  locals.user ? json({ activity: await listCloudActivity(locals.user.id, url.searchParams.get('hash') || undefined) }) : no(SIGN_IN, 401);
