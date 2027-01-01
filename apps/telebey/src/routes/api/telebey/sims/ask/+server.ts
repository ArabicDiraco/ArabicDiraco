import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { askForData } from '$lib/server/business';
import { ownedBy } from '$lib/server/ownEmail';
import { sorry } from '$lib/server/sorry';
import { listSims } from '$lib/server/telebeyStore';

/** Somebody with a line of their company asks whoever pays for more data. */
export const POST: RequestHandler = async ({ locals, request }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const { simId } = (await request.json()) as { simId?: string };
    const sim = (await listSims(ownedBy(locals.user))).find((s) => s.id === simId);
    if (!sim) return json({ error: 'That line isn’t on your account.' }, { status: 404 });
    await askForData(sim, locals.user);
    return json({ ok: true });
  } catch (err) {
    return sorry(err, 'That didn’t work. Try again.', 409);
  }
};
