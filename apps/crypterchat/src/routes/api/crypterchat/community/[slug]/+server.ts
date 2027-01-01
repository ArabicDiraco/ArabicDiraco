import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkAdmin, requireAdmin } from '$lib/server/adminAccess';
import {
  addCommunityComment,
  deleteCommunityComment,
  deleteCommunityPost,
  getCommunityPost,
  likeCommunityPost
} from '$lib/server/crypterStore';

export const GET: RequestHandler = async ({ params }) => {
  const post = getCommunityPost(params.slug, false);
  if (!post) return json({ error: 'Discussion not found.' }, { status: 404 });
  return json({ post });
};

export const POST: RequestHandler = async ({ params, request, locals }) => {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action || 'comment');

  if (action === 'like') {
    const likes = likeCommunityPost(params.slug);
    if (likes === null) return json({ error: 'Discussion not found.' }, { status: 404 });
    return json({ likes });
  }

  if (action === 'deleteComment') {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const ok = deleteCommunityComment(params.slug, String(body.commentId || ''));
    if (!ok) return json({ error: 'Comment not found.' }, { status: 404 });
    return json({ ok: true });
  }

  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (!isAdmin && !locals.user) {
    return json({ error: 'Connect your wallet to post a reply.' }, { status: 401 });
  }
  const text = typeof body.body === 'string' ? body.body.trim() : '';
  if (text.length < 2) {
    return json({ error: 'Comment cannot be empty.' }, { status: 400 });
  }
  const authorName = isAdmin ? 'CrypterChat Core' : locals.user!.displayName;
  const authorHandle = isAdmin
    ? '@crypterchat'
    : `@${locals.user!.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'member'}`;

  const comment = addCommunityComment(params.slug, { authorName, authorHandle, body: text });
  if (!comment) return json({ error: 'Discussion not found.' }, { status: 404 });
  return json({ comment }, { status: 201 });
};

export const DELETE: RequestHandler = async ({ params, request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const ok = deleteCommunityPost(params.slug);
  if (!ok) return json({ error: 'Discussion not found.' }, { status: 404 });
  return json({ ok: true });
};
