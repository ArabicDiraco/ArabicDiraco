import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteCommunityPost } from '$lib/server/telebeySiteStore';
import { sorry } from '$lib/server/sorry';

export const DELETE: RequestHandler = async ({ params, request, locals }) => {
  const isAdmin = !!locals.admin;
  if (!isAdmin && !locals.user) {
    return json({ error: 'Sign in first.' }, { status: 401 });
  }
  try {
    const ok = await deleteCommunityPost(params.id, { userId: locals.user?.id ?? null, isAdmin });
    if (!ok) return json({ error: 'Post not found.' }, { status: 404 });
    return json({ deleted: true });
  } catch (err) {
    return sorry(err, 'Forbidden.', 403);
  }
};
