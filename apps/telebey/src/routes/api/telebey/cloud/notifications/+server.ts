import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { no, SIGN_IN } from '$lib/server/cloudDoor';
import { deleteCloudNotification, listCloudNotifications, markNotificationsRead } from '$lib/server/cloudStore';

export const GET: RequestHandler = async ({ locals }) => (locals.user ? json(await listCloudNotifications(locals.user)) : no(SIGN_IN, 401));

export const PATCH: RequestHandler = async ({ locals }) => {
  if (!locals.user) return no(SIGN_IN, 401);
  await markNotificationsRead(locals.user);
  return json({ ok: true });
};

export const DELETE: RequestHandler = async ({ locals, url }) => {
  if (!locals.user) return no(SIGN_IN, 401);
  await deleteCloudNotification(locals.user, url.searchParams.get('id') ?? '');
  return json({ ok: true });
};
