import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkAdmin } from '$lib/server/adminAccess';
import { deleteCommunityPost } from '$lib/server/telebeySiteStore';

export const DELETE: RequestHandler = async ({ params, request, locals }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (!isAdmin && !locals.user) {
    return json({ error: 'Sign in first.' }, { status: 401 });
  }
  try {
    const ok = await deleteCommunityPost(params.id, { userId: locals.user?.id ?? null, isAdmin });
    if (!ok) return json({ error: 'Post not found.' }, { status: 404 });
    return json({ deleted: true });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Forbidden.' }, { status: 403 });
  }
};
