import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { memberLines } from '$lib/server/memberLines';
import { ownedBy } from '$lib/server/ownEmail';
import { refreshLines } from '$lib/server/sync';
import { supplier } from '$lib/server/supplier';
import { listSims } from '$lib/server/telebeyStore';

/** Asks the supplier for new readings of the member's lines, then returns the lines. `live` is false when there is no supplier to ask. */
export const POST: RequestHandler = async ({ locals }) => {
  if (!locals.user) return json({ error: 'Sign in first, so we know whose line this is.' }, { status: 401 });
  await refreshLines(await listSims(ownedBy(locals.user)));
  return json({ items: await memberLines(locals.user), live: !!supplier() }, { headers: { 'cache-control': 'no-store' } });
};
