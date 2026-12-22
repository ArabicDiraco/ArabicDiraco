import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createCommunityReply } from '$lib/server/telebeySiteStore';

export const POST: RequestHandler = async ({ params, request, locals }) => {
  if (!locals.user) {
    return json({ error: 'Sign in with AUTHENTIC to reply.' }, { status: 401 });
  }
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
    return json({ error: err instanceof Error ? err.message : 'Could not post reply.' }, { status: 400 });
  }
};
