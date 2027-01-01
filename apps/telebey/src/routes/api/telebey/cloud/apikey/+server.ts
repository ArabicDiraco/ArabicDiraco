import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { no, problem, SIGN_IN } from '$lib/server/cloudDoor';
import { generateUserApiKey, getUserApiKey, revokeUserApiKey } from '$lib/server/cloudStore';
import { visitor } from '$lib/server/limit';
import { note } from '$lib/server/securityLog';

export const GET: RequestHandler = async ({ locals }) => (locals.user ? json({ key: await getUserApiKey(locals.user.id) }) : no(SIGN_IN, 401));

export const POST: RequestHandler = async (event) => {
  const { user } = event.locals;
  if (!user) return no(SIGN_IN, 401);
  try {
    const made = await generateUserApiKey(user);
    void note('member.key', { who: user.id, address: visitor(event).ip });
    return json(made, { status: 201, headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return problem(err);
  }
};

export const DELETE: RequestHandler = async ({ locals }) => {
  if (!locals.user) return no(SIGN_IN, 401);
  await revokeUserApiKey(locals.user.id);
  return json({ ok: true });
};
