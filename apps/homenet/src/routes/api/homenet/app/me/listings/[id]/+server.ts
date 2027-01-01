import type { RequestHandler } from './$types';
import { problem, reply } from '$lib/server/appMember';
import { deleteProperty, getPropertyByIdOrSlug, updateProperty } from '$lib/server/homenetStore';
import { parseListingForm } from '$lib/server/listingForm';
import { requireProfile } from '$lib/server/session';
import { deletePhotos } from '$lib/server/uploads';

/** The member's own listing; someone else's is "not found". */
async function own(locals: App.Locals, id: string) {
  const profile = await requireProfile(locals);
  const property = await getPropertyByIdOrSlug(id);
  return { profile, property: property?.ownerId === profile.id ? property : null };
}

export const POST: RequestHandler = async ({ locals, params, request }) => {
  const { profile, property } = await own(locals, params.id);
  if (!property) return problem(locals, 'Property not found', 404);
  const parsed = await parseListingForm(await request.formData(), profile, property);
  if (!parsed.ok) return problem(locals, parsed.error);
  await updateProperty(property.id, parsed.input);
  await deletePhotos(property.images.filter((url) => !parsed.input.images?.includes(url)));
  return reply({ id: property.id });
};

export const DELETE: RequestHandler = async ({ locals, params }) => {
  const { property } = await own(locals, params.id);
  if (!property) return problem(locals, 'Property not found', 404);
  await deleteProperty(property.id);
  await deletePhotos(property.images);
  return reply({ ok: true });
};
