import { coverAddress } from '$lib/server/listen/shows';
import { passOn } from '$lib/server/pictures';
import type { RequestHandler } from './$types';

/** The picture of one episode, or the cover of its show when it has none. */
export const GET: RequestHandler = async ({ params }) => passOn(await coverAddress(params.show, params.episode));
