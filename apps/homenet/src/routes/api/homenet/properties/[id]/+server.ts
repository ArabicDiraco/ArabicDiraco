import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readBody, readProperty } from '$lib/server/adminInput';
import { deletePhotos } from '$lib/server/uploads';
import { deleteProperty, getPropertyByIdOrSlug, updateProperty } from '$lib/server/homenetStore';

export const GET: RequestHandler = async ({ params }) => {
  const property = await getPropertyByIdOrSlug(params.id);
  if (!property) return json({ error: 'Property not found.' }, { status: 404 });
  return json({ property }, { headers: { 'cache-control': 'no-store' } });
};

export const PATCH: RequestHandler = async ({ params, request }) => {
  const body = await readBody(request);
  if (!body) return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  const parsed = readProperty(body);
  if (parsed.problem !== undefined) return json({ error: parsed.problem }, { status: 400 });
  const before = await getPropertyByIdOrSlug(params.id);
  if (!before) return json({ error: 'Property not found.' }, { status: 404 });
  const patch = parsed.value;
  if (patch.purpose === 'buy') patch.pricePeriod = 'total';
  const updated = (await updateProperty(before.id, patch))!;
  await deletePhotos(before.images.filter((src) => !updated.images.includes(src)));
  return json({ property: updated });
};

export const DELETE: RequestHandler = async ({ params }) => {
  const property = await getPropertyByIdOrSlug(params.id);
  if (property) {
    await deleteProperty(property.id);
    await deletePhotos(property.images);
  }
  return json({ deleted: true });
};
