import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openDb } from '$lib/server/db';

/** For whoever watches the server, such as Docker. It says no more than whether the site works. */
export const GET: RequestHandler = async () => {
  const ok = await openDb().then((db) => db.execute('SELECT 1')).then(() => true, (err) => (console.error('[health]', err), false));
  return json({ status: ok ? 'ok' : 'down' }, { status: ok ? 200 : 503, headers: { 'cache-control': 'no-store' } });
};
