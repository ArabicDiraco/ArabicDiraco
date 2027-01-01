import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TOO_MANY, tooMany } from '$lib/server/limit';
import { createCommunityPost, listCommunityPosts } from '$lib/server/telebeySiteStore';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ locals }) => {
  const data = await listCommunityPosts(locals.user?.id ?? null, !!locals.admin);
  return json(data);
};

export const POST: RequestHandler = async (event) => {
  const { request, locals } = event;
  if (!locals.user) {
    return json({ error: 'Sign in with AUTHENTIC to publish a post.' }, { status: 401 });
  }
  if (tooMany(event, 'post', 30)) return json({ error: TOO_MANY }, { status: 429 });
  try {
    const body = await request.json();
    const post = await createCommunityPost({
      userId: locals.user.id,
      authorName: locals.user.displayName,
      authorUsername: locals.user.username,
      title: typeof body.title === 'string' ? body.title : '',
      content: String(body.content ?? ''),
      topic: typeof body.topic === 'string' ? body.topic : undefined,
      roomSlug: typeof body.roomSlug === 'string' ? body.roomSlug : undefined,
      kind: body.kind === 'question' || body.kind === 'poll' ? body.kind : 'discussion',
      pollQuestion: typeof body.pollQuestion === 'string' ? body.pollQuestion : '',
      pollOptions: Array.isArray(body.pollOptions) ? body.pollOptions.map((o: unknown) => String(o ?? '')) : []
    });
    return json({ post }, { status: 201 });
  } catch (err) {
    return sorry(err, 'Could not publish post.');
  }
};
