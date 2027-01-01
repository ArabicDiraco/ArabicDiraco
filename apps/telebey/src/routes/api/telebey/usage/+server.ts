import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ownedBy } from '$lib/server/ownEmail';
import { supplier } from '$lib/server/supplier';
import { syncMinutes } from '$lib/server/sync';
import { listSims } from '$lib/server/telebeyStore';
import { usageHistory } from '$lib/server/usage';

/** Use per line, day and country over the last year. `everyMinutes` is null when readings are entered by hand. */
export const GET: RequestHandler = async ({ locals }) => {
  if (!locals.user) return json({ error: 'Sign in first, so we know whose line this is.' }, { status: 401 });
  const sims = await listSims(ownedBy(locals.user));
  return json({ items: await usageHistory(sims.map((s) => s.id)), everyMinutes: supplier() ? syncMinutes() : null });
};
