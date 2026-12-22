import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkAdmin } from '$lib/server/adminAccess';
import { createMessage, listMessages } from '$lib/server/telebeySiteStore';

export const GET: RequestHandler = async ({ request, locals }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (isAdmin) {
    const items = await listMessages();
    return json({ items });
  }
  if (!locals.user) {
    return json({ error: 'Sign in to view your messages.' }, { status: 401 });
  }
  const items = await listMessages({ userId: locals.user.id, email: locals.user.email });
  return json({ items });
};

export const POST: RequestHandler = async ({ request, locals }) => {
  try {
    const body = await request.json();
    const item = await createMessage({
      kind: body.kind === 'homenet' ? 'homenet' : 'support',
      userId: locals.user?.id ?? null,
      name: String(body.name || locals.user?.displayName || ''),
      email: String(body.email || locals.user?.email || ''),
      subject: String(body.subject ?? ''),
      message: String(body.message ?? '')
    });
    return json({ item }, { status: 201 });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not send message.' }, { status: 400 });
  }
};
