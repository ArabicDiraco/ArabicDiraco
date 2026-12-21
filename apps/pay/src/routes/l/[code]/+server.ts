import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { payUrl } from '$lib/server/diro';

/** The checkout moved to Diraco Diro. Links and QR codes printed earlier (pay.diraco.com/l/{code}) keep working. */
export const GET: RequestHandler = ({ params }) => redirect(308, payUrl(params.code));
