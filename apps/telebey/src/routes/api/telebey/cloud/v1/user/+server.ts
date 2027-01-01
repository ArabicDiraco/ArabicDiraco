import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { cloudKey, NO_KEY, no } from '$lib/server/cloudDoor';
import { getUserSpace } from '$lib/server/cloudStore';

export const GET: RequestHandler = async (event) => {
  const user = await cloudKey(event);
  if (!user) return no(NO_KEY, 401);
  return json({ user: { id: user.id, email: user.email, displayName: user.displayName }, space: await getUserSpace(user.id) });
};
