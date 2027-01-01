import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/adminAccess';
import { listCaseStudies, upsertCaseStudy } from '$lib/server/crypterStore';

export const GET: RequestHandler = async () => {
  return json({ items: listCaseStudies() });
};

export const POST: RequestHandler = async ({ request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.title !== 'string' || typeof body.body !== 'string') {
    return json({ error: 'title and body are required.' }, { status: 400 });
  }
  const item = upsertCaseStudy({
    id: typeof body.id === 'string' ? body.id : undefined,
    name: typeof body.name === 'string' ? body.name : undefined,
    title: body.title,
    body: body.body,
    isQuote: Boolean(body.isQuote),
    linkText: typeof body.linkText === 'string' ? body.linkText : undefined,
    accentColor: typeof body.accentColor === 'string' ? body.accentColor : undefined,
    accentBg: typeof body.accentBg === 'string' ? body.accentBg : undefined
  });
  return json({ item }, { status: 201 });
};
