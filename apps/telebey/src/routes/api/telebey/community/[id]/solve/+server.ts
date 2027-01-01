import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TOO_MANY, tooMany } from '$lib/server/limit';
import { markCommunitySolved } from '$lib/server/telebeySiteStore';
import { sorry } from '$lib/server/sorry';

export const POST: RequestHandler = async (event) => {
  const { params, request, locals } = event;
  if (!locals.user && !locals.admin) return json({ error: 'Sign in to mark an answer.' }, { status: 401 });
  if (tooMany(event, 'community_solve', 40)) return json({ error: TOO_MANY }, { status: 429 });
  try {
    const body = await request.json();
    const result = await markCommunitySolved(params.id, String(body.replyId ?? ''), {
      userId: locals.user?.id ?? null,
      isAdmin: !!locals.admin
    });
    return json(result);
  } catch (err) {
    return sorry(err, 'Could not mark best answer.');
  }
};
