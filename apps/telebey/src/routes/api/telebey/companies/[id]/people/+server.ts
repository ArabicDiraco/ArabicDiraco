import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { addPerson, changePerson, removePerson } from '$lib/server/business';
import { sorry } from '$lib/server/sorry';

export const POST: RequestHandler = async ({ locals, params, request }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const body = (await request.json()) as { action?: string; email?: string; name?: string; role?: string; lines?: string };
    if (body.action === 'add') await addPerson(params.id, body, locals.user);
    else if (body.action === 'change') await changePerson(params.id, body, locals.user);
    else if (body.action === 'remove') await removePerson(params.id, body, locals.user);
    else return json({ error: 'Unknown action.' }, { status: 400 });
    return json({ ok: true });
  } catch (err) {
    return sorry(err, 'That didn’t work. Try again.', 409);
  }
};
