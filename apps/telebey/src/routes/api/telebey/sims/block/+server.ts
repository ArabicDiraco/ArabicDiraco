import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { forOwner } from '$lib/server/memberLines';
import { blockOwnSim } from '$lib/server/simFlow';
import { sorry } from '$lib/server/sorry';

export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) return json({ error: 'Sign in first, so we know whose line this is.' }, { status: 401 });
  try {
    const body = await request.json();
    return json({ sim: forOwner(await blockOwnSim(String(body.simId ?? ''), locals.user)) });
  } catch (err) {
    return sorry(err, 'Could not block this SIM.');
  }
};
