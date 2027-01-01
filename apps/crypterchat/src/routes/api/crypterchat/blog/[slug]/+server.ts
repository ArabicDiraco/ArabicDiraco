import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/adminAccess';
import { deleteBlogPost, getBlogPost, upsertBlogPost } from '$lib/server/crypterStore';

export const GET: RequestHandler = async ({ params }) => {
  const post = getBlogPost(params.slug);
  if (!post) return json({ error: 'Blog post not found.' }, { status: 404 });
  return json({ post });
};

export const PATCH: RequestHandler = async ({ params, request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const existing = getBlogPost(params.slug);
  if (!existing) return json({ error: 'Blog post not found.' }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const post = upsertBlogPost({
    ...existing,
    ...body,
    id: existing.id,
    slug: typeof body.slug === 'string' && body.slug.trim() ? body.slug : existing.slug,
    title: typeof body.title === 'string' ? body.title : existing.title,
    excerpt: typeof body.excerpt === 'string' ? body.excerpt : existing.excerpt,
    bodyMarkdown: typeof body.bodyMarkdown === 'string' ? body.bodyMarkdown : existing.bodyMarkdown
  });
  return json({ post });
};

export const DELETE: RequestHandler = async ({ params, request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const ok = deleteBlogPost(params.slug);
  if (!ok) return json({ error: 'Blog post not found.' }, { status: 404 });
  return json({ ok: true });
};
