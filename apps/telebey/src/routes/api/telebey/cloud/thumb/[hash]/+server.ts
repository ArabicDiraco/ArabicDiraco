import type { RequestHandler } from './$types';
import { cloudUser, cloudVisitor, no, SIGN_IN } from '$lib/server/cloudDoor';
import { saveCloudThumb, streamCloudThumb } from '$lib/server/cloudStore';
import { TOO_MANY, tooManyBy } from '$lib/server/limit';

/** The small picture of a photo or video. For the same people as the file itself. */
export const GET: RequestHandler = async (event) =>
  (await streamCloudThumb(event.params.hash, cloudVisitor(event, event.url.searchParams.get('link')))) ?? no('That isn’t there any more, or it isn’t shared with you.', 404);

/** `?of=` is when the file last changed, as the sender knows it. */
export const PUT: RequestHandler = async (event) => {
  const who = await cloudUser(event);
  if (!who) return no(SIGN_IN, 401);
  if (tooManyBy(who.user.id, 'cloud thumbs', 3000)) return no(TOO_MANY, 429);
  const bytes = Buffer.from(await event.request.arrayBuffer());
  return (await saveCloudThumb(who.user, event.params.hash, bytes, event.url.searchParams.get('of') ?? '')) ? new Response(null, { status: 204 }) : no('That small picture doesn’t belong to this file.');
};
