import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createCommunityPost, listCommunityPosts } from '$lib/server/telebeySiteStore';

export const GET: RequestHandler = async ({ locals }) => {
  const data = await listCommunityPosts(locals.user?.id ?? null);
  return json(data);
};

export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) {
    return json({ error: 'Sign in with AUTHENTIC to publish a post.' }, { status: 401 });
  }
  try {
    const body = await request.json();
    const post = await createCommunityPost({
      userId: locals.user.id,
      authorName: locals.user.displayName,
      authorUsername: locals.user.username,
      content: String(body.content ?? ''),
      topic: String(body.topic ?? 'General')
    });
    return json({ post }, { status: 201 });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not publish post.' }, { status: 400 });
  }
};
