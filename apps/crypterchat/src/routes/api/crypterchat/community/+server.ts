import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkAdmin } from '$lib/server/adminAccess';
import { createCommunityPost, listCommunityPosts } from '$lib/server/crypterStore';

export const GET: RequestHandler = async ({ url }) => {
  const q = url.searchParams.get('q') || undefined;
  const tag = url.searchParams.get('tag') || undefined;
  const sortRaw = url.searchParams.get('sortBy');
  const sortBy =
    sortRaw === 'popular' || sortRaw === 'comments' ? sortRaw : 'latest';
  return json({ posts: listCommunityPosts({ q, tag, sortBy }) });
};

export const POST: RequestHandler = async ({ request, locals }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (!isAdmin && !locals.user) {
    return json({ error: 'Connect your wallet to start a discussion.' }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.title !== 'string' || typeof body.bodyMarkdown !== 'string') {
    return json({ error: 'Title and content are required.' }, { status: 400 });
  }
  if (body.title.trim().length < 4 || body.bodyMarkdown.trim().length < 10) {
    return json({ error: 'Title (min 4 chars) and content (min 10 chars) are required.' }, { status: 400 });
  }

  const tags = Array.isArray(body.tags)
    ? body.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
    : typeof body.tag === 'string' && body.tag.trim()
      ? [body.tag.trim().toLowerCase()]
      : ['protocols'];

  const authorName = isAdmin
    ? (typeof body.authorName === 'string' && body.authorName.trim()) || 'CrypterChat Core'
    : locals.user!.displayName;
  const authorHandle = isAdmin
    ? '@crypterchat'
    : `@${locals.user!.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'member'}`;

  const post = createCommunityPost({
    title: body.title,
    bodyMarkdown: body.bodyMarkdown,
    tags,
    authorName,
    authorHandle,
    pinned: isAdmin ? Boolean(body.pinned) : false
  });
  return json({ post }, { status: 201 });
};
