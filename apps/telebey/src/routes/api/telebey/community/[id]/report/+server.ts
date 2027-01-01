import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TOO_MANY, tooMany } from '$lib/server/limit';
import { reportCommunityItem } from '$lib/server/telebeySiteStore';
import { sorry } from '$lib/server/sorry';

export const POST: RequestHandler = async (event) => {
  const { params, request, locals } = event;
  if (!locals.user) return json({ error: 'Sign in to report a post.' }, { status: 401 });
  if (tooMany(event, 'community_report', 20)) return json({ error: TOO_MANY }, { status: 429 });
  try {
    const body = await request.json();
    const result = await reportCommunityItem({
      postId: params.id,
      replyId: typeof body.replyId === 'string' ? body.replyId : '',
      userId: locals.user.id,
      reason: String(body.reason ?? '')
    });
    return json(result, { status: 201 });
  } catch (err) {
    return sorry(err, 'Could not submit report.');
  }
};
