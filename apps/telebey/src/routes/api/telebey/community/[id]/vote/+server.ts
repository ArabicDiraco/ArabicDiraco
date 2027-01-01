import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TOO_MANY, tooMany } from '$lib/server/limit';
import { voteCommunityPoll } from '$lib/server/telebeySiteStore';
import { sorry } from '$lib/server/sorry';

export const POST: RequestHandler = async (event) => {
  const { params, request, locals } = event;
  if (!locals.user) return json({ error: 'Sign in with AUTHENTIC to vote in polls.' }, { status: 401 });
  if (tooMany(event, 'community_vote', 60)) return json({ error: TOO_MANY }, { status: 429 });
  try {
    const body = await request.json();
    const poll = await voteCommunityPoll(params.id, locals.user.id, Number(body.optionIndex));
    return json({ poll });
  } catch (err) {
    return sorry(err, 'Could not record vote.');
  }
};
