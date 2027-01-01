import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { businessPage, changeBusiness, closeBusiness } from '$lib/server/business';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ locals, params }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  const page = await businessPage(locals.user, params.id);
  return page ? json(page, { headers: { 'cache-control': 'private, no-store' } }) : json({ error: 'That company isn’t on your account.' }, { status: 404 });
};

export const PATCH: RequestHandler = async ({ locals, params, request }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  try {
    await changeBusiness(params.id, await request.json(), locals.user);
    return json({ ok: true });
  } catch (err) {
    return sorry(err, 'That didn’t work. Try again.', 409);
  }
};

export const DELETE: RequestHandler = async ({ locals, params }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  try {
    await closeBusiness(params.id, locals.user);
    return json({ ok: true });
  } catch (err) {
    return sorry(err, 'That didn’t work. Try again.', 409);
  }
};
