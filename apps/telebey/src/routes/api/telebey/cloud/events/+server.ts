import type { RequestHandler } from './$types';
import { cloudUser, no, SIGN_IN } from '$lib/server/cloudDoor';
import { cloudEventStream } from '$lib/server/cloudEvents';

/** Stays open and says when something changes, so the computer shows a photo as soon as the phone has sent it. */
export const GET: RequestHandler = async (event) => {
  const who = await cloudUser(event);
  return who ? cloudEventStream(who.user.id) : no(SIGN_IN, 401);
};
