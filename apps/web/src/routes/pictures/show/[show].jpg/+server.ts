import { coverAddress } from '$lib/server/listen/shows';
import { passOn } from '$lib/server/pictures';
import type { RequestHandler } from './$types';

/** The cover of a podcast. The address ends with .jpg because pictures go to visitors from every country. */
export const GET: RequestHandler = async ({ params }) => passOn(await coverAddress(params.show));
