import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { changeOwnLine } from '$lib/server/simFlow';
import { sorry } from '$lib/server/sorry';

/** Takes a finished line off the account. The SIM or eSIM itself stays as it is, also in the phone. */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) return json({ error: 'Sign in first, so we know whose line this is.' }, { status: 401 });
  try {
    const body = await request.json();
    await changeOwnLine(String(body.simId ?? ''), { hidden: true }, locals.user);
    return json({ ok: true });
  } catch (err) {
    return sorry(err, 'Could not remove this line.');
  }
};
