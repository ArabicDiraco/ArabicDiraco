import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { setBanned } from '$lib/server/accountStore';

/** Admin: `{banned}` closes the account of a member who broke the rules, or opens it again. */
export const PATCH: RequestHandler = async ({ params, request }) => {
  const body = await request.json().catch(() => null);
  if (typeof body?.banned !== 'boolean') return json({ error: 'Invalid request.' }, { status: 400 });
  if (!(await setBanned(params.id, body.banned))) return json({ error: 'Member not found.' }, { status: 404 });
  return json({ ok: true });
};
