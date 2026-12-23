import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { siteStatus } from '$lib/server/status';

/** For a service that watches whether the website works: 200 when it does, 503 when a part of it doesn't. */
export const GET: RequestHandler = async ({ locals }) => {
  const status = await siteStatus(locals);
  return json(status, { status: status.ok ? 200 : 503, headers: { 'cache-control': 'no-store' } });
};
