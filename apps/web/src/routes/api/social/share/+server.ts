import { json, type RequestHandler } from '@sveltejs/kit';
import { normalizeContentId, normalizeContentType, recordShare } from '$lib/server/socialStore';

export const POST: RequestHandler = async ({ request, locals }) => {
  let body: { contentId?: unknown; contentType?: unknown; channel?: unknown } = {};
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

  const channel = typeof body.channel === 'string' ? body.channel : 'link';
  try {
    const result = await recordShare(contentType, contentId, locals.user?.id ?? null, channel);
    return json(result, { headers: { 'cache-control': 'no-store' } });
  } catch {
    // Sharing itself worked; this server only has no place to count it.
    return new Response(null, { status: 204 });
  }
};
