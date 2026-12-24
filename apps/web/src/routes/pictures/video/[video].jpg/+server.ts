import { passOn } from '$lib/server/pictures';
import { isVideoId } from '$lib/server/watch';
import type { RequestHandler } from './$types';

/** The picture of a video on YouTube. */
export const GET: RequestHandler = ({ params }) => passOn(isVideoId(params.video) ? `https://i.ytimg.com/vi/${params.video}/hqdefault.jpg` : undefined);
