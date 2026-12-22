import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { updateMessageStatus, type SupportMessage } from '$lib/server/telebeySiteStore';

const ALLOWED = new Set<SupportMessage['status']>(['open', 'in_progress', 'resolved']);

export const PATCH: RequestHandler = async ({ params, request }) => {
  try {
    const body = (await request.json()) as { status?: SupportMessage['status'] };
    if (!body.status || !ALLOWED.has(body.status)) {
      return json({ error: 'Invalid message status.' }, { status: 400 });
    }
    const item = await updateMessageStatus(params.id, body.status, 'admin');
    if (!item) return json({ error: 'Message not found.' }, { status: 404 });
    return json({ item });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not update message.' }, { status: 400 });
  }
};
