import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { toggleCommunityLike } from '$lib/server/telebeySiteStore';
import { sorry } from '$lib/server/sorry';

export const POST: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) {
    return json({ error: 'Sign in with AUTHENTIC to like posts.' }, { status: 401 });
  }
  try {
    const res = await toggleCommunityLike(params.id, locals.user.id);
    return json(res);
  } catch (err) {
    return sorry(err, 'Could not toggle like.');
  }
};
