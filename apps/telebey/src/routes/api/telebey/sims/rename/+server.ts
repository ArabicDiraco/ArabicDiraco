import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { changeOwnLine } from '$lib/server/simFlow';
import { sorry } from '$lib/server/sorry';

/** The customer's own name for a line. Empty takes it off again. */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) return json({ error: 'Sign in first, so we know whose line this is.' }, { status: 401 });
  try {
    const body = await request.json();
    await changeOwnLine(String(body.simId ?? ''), { nickname: String(body.name ?? '') }, locals.user);
    return json({ ok: true });
  } catch (err) {
    return sorry(err, 'Could not save that name.');
  }
};
