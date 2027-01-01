import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TOO_MANY, tooMany } from '$lib/server/limit';
import { toggleCommunityFollow } from '$lib/server/telebeySiteStore';
import { sorry } from '$lib/server/sorry';

export const POST: RequestHandler = async (event) => {
  const { params, locals } = event;
  if (!locals.user) return json({ error: 'Sign in with AUTHENTIC to follow members.' }, { status: 401 });
  if (tooMany(event, 'community_follow', 60)) return json({ error: TOO_MANY }, { status: 429 });
  try {
    const result = await toggleCommunityFollow(locals.user.id, params.id);
    return json(result);
  } catch (err) {
    return sorry(err, 'Could not update follow status.');
  }
};
