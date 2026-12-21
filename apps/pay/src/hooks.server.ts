import type { Handle } from '@sveltejs/kit';
import { getSessionUser } from '$lib/server/session';

/** Who is signed in (through auth.diraco.com), for every page. */
export const handle: Handle = async ({ event, resolve }) => {
  event.locals.user = await getSessionUser(event.cookies).catch(() => null);
  return resolve(event);
};
