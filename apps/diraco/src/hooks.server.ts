import type { Handle } from '@sveltejs/kit';
import { getSessionUser } from '$lib/server/session';

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.user = await getSessionUser(event.cookies).catch(() => null);
  return resolve(event);
};
