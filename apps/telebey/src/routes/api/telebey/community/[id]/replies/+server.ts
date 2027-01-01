import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TOO_MANY, tooMany } from '$lib/server/limit';
import { createCommunityReply } from '$lib/server/telebeySiteStore';
import { sorry } from '$lib/server/sorry';

export const POST: RequestHandler = async (event) => {
  const { params, request, locals } = event;
  if (!locals.user) {
    return json({ error: 'Sign in with AUTHENTIC to reply.' }, { status: 401 });
  }
  if (tooMany(event, 'post', 30)) return json({ error: TOO_MANY }, { status: 429 });
  try {
    const body = await request.json();
    const reply = await createCommunityReply({
      postId: params.id,
      userId: locals.user.id,
      authorName: locals.user.displayName,
      authorUsername: locals.user.username,
      content: String(body.content ?? '')
    });
    return json({ reply }, { status: 201 });
  } catch (err) {
    return sorry(err, 'Could not post reply.');
  }
};
