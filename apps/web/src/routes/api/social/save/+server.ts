import { json, type RequestHandler } from '@sveltejs/kit';
import { normalizeContentId, normalizeContentType, toggleSave } from '$lib/server/socialStore';

export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) {
    return json({ error: 'login_required' }, { status: 401 });
  }

  let body: { contentId?: unknown; contentType?: unknown; title?: unknown; slug?: unknown; author?: unknown } = {};
  try {
    body = ((await request.json()) ?? {}) as typeof body;
  } catch {
    return json({ error: 'invalid_json' }, { status: 400 });
  }

  const contentId = normalizeContentId(body.contentId);
  const contentType = normalizeContentType(body.contentType ?? 'Article');
  if (!contentId || !contentType) {
    return json({ error: 'invalid_content' }, { status: 400 });
  }

  const result = await toggleSave(contentType, contentId, locals.user.id, {
    title: typeof body.title === 'string' ? body.title : undefined,
    slug: typeof body.slug === 'string' ? body.slug : undefined,
    author: typeof body.author === 'string' ? body.author : undefined
  });

  return json(result, { headers: { 'cache-control': 'no-store' } });
};
