import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/adminAccess';
import { listAllDocs, readDocMarkdown, writeDocMarkdown } from '$lib/server/crypterStore';

export const GET: RequestHandler = async ({ url }) => {
  const id = url.searchParams.get('id');
  if (id) {
    const doc = readDocMarkdown(id);
    if (!doc) return json({ error: 'Document not found.' }, { status: 404 });
    return json({ doc });
  }
  return json({ docs: listAllDocs() });
};

export const PUT: RequestHandler = async ({ request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.id !== 'string' || typeof body.markdown !== 'string') {
    return json({ error: 'id and markdown are required.' }, { status: 400 });
  }
  const meta = writeDocMarkdown(body.id, body.markdown);
  if (!meta) return json({ error: 'Unknown documentation ID.' }, { status: 404 });
  return json({ meta, ok: true });
};
