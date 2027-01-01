import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TOO_MANY, tooMany } from '$lib/server/limit';
import { toggleCommunityGroup } from '$lib/server/telebeySiteStore';
import { sorry } from '$lib/server/sorry';

export const POST: RequestHandler = async (event) => {
  const { params, locals } = event;
  if (!locals.user) return json({ error: 'Sign in with AUTHENTIC to join a group.' }, { status: 401 });
  if (tooMany(event, 'community_group', 60)) return json({ error: TOO_MANY }, { status: 429 });
  try {
    const result = await toggleCommunityGroup(params.slug, locals.user.id, locals.user.displayName);
    return json(result);
  } catch (err) {
    return sorry(err, 'Could not update group membership.');
  }
};
