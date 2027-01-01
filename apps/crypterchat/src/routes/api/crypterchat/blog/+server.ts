import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/adminAccess';
import { listBlogPosts, upsertBlogPost } from '$lib/server/crypterStore';

export const GET: RequestHandler = async () => {
  return json({ posts: listBlogPosts() });
};

export const POST: RequestHandler = async ({ request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.title !== 'string' || typeof body.bodyMarkdown !== 'string') {
    return json({ error: 'title and bodyMarkdown are required.' }, { status: 400 });
  }
  const post = upsertBlogPost({
    slug: typeof body.slug === 'string' ? body.slug : undefined,
    title: body.title,
    excerpt:
      typeof body.excerpt === 'string' && body.excerpt.trim()
        ? body.excerpt
        : body.bodyMarkdown.replace(/[#*_`>\-\n]+/g, ' ').trim().slice(0, 180),
    bodyMarkdown: body.bodyMarkdown,
    tag: typeof body.tag === 'string' ? body.tag : 'Update',
    author: typeof body.author === 'string' ? body.author : 'CrypterChat Team',
    date: typeof body.date === 'string' ? body.date : undefined,
    thumbColor:
      body.thumbColor === 'bt-green' || body.thumbColor === 'bt-amber' ? body.thumbColor : 'bt-blue'
  });
  return json({ post }, { status: 201 });
};
