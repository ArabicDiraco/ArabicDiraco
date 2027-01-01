import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkAdmin } from '$lib/server/adminAccess';
import { listApiLogs } from '$lib/server/crypterStore';

export const GET: RequestHandler = async ({ request, locals, url }) => {
  const limit = Math.min(250, Math.max(1, Number(url.searchParams.get('limit') || 100)));
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (isAdmin && (url.searchParams.has('all') || !locals.user)) {
    return json({ logs: listApiLogs(undefined, limit) });
  }
  if (!locals.user) {
    return json({ error: 'Connect your wallet to inspect your API logs.' }, { status: 401 });
  }
  return json({ logs: listApiLogs(locals.user.id, limit) });
};
