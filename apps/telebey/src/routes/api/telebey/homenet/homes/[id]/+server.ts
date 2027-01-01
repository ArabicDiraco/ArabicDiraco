import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { leaveHome, moveLine } from '$lib/server/homenet';
import { sorry } from '$lib/server/sorry';

/** `leave`: they don't want HomeNet at this address any more. `move`: the line of another address comes here. */
export const POST: RequestHandler = async ({ locals, params, request }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const body = (await request.json()) as { action?: string; from?: string };
    if (body.action === 'leave') await leaveHome(params.id, locals.user);
    else if (body.action === 'move') await moveLine(params.id, String(body.from ?? ''), locals.user);
    else return json({ error: 'Unknown action.' }, { status: 400 });
    return json({ ok: true });
  } catch (err) {
    return sorry(err, 'That didn’t work. Try again.', 409);
  }
};
