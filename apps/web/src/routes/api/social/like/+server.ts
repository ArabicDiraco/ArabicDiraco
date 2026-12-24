import { json, type RequestHandler } from '@sveltejs/kit';
import { normalizeContentId, normalizeContentType, toggleLike } from '$lib/server/socialStore';

export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) {
    return json({ error: 'login_required' }, { status: 401 });
  }

  let body: { contentId?: unknown; contentType?: unknown } = {};
  try {
    body = ((await request.json()) ?? {}) as { contentId?: unknown; contentType?: unknown };
  } catch {
    return json({ error: 'invalid_json' }, { status: 400 });
  }

  const contentId = normalizeContentId(body.contentId);
  const contentType = normalizeContentType(body.contentType ?? 'Article');
  if (!contentId || !contentType) {
    return json({ error: 'invalid_content' }, { status: 400 });
  }

  const result = await toggleLike(contentType, contentId, locals.user.id);
  return json(result, { headers: { 'cache-control': 'no-store' } });
};
