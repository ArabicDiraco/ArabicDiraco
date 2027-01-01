import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/adminAccess';
import { deleteCaseStudy, getCaseStudy, upsertCaseStudy } from '$lib/server/crypterStore';

export const GET: RequestHandler = async ({ params }) => {
  const item = getCaseStudy(params.id);
  if (!item) return json({ error: 'Case study not found.' }, { status: 404 });
  return json({ item });
};

export const PATCH: RequestHandler = async ({ params, request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const existing = getCaseStudy(params.id);
  if (!existing) return json({ error: 'Case study not found.' }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const item = upsertCaseStudy({
    ...existing,
    ...body,
    id: existing.id,
    title: typeof body.title === 'string' ? body.title : existing.title,
    body: typeof body.body === 'string' ? body.body : existing.body
  });
  return json({ item });
};

export const DELETE: RequestHandler = async ({ params, request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const ok = deleteCaseStudy(params.id);
  if (!ok) return json({ error: 'Case study not found.' }, { status: 404 });
  return json({ ok: true });
};
