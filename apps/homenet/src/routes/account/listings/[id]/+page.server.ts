import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { localizeHref, translate } from '$lib/i18n';
import { deleteProperty, getPropertyByIdOrSlug, updateProperty } from '$lib/server/homenetStore';
import { choosableAgents, parseListingForm } from '$lib/server/listingForm';
import { localizeAgent } from '$lib/server/localize';
import { deletePhotos } from '$lib/server/uploads';
import { requireProfile } from '$lib/server/session';

/** The member's own listing; someone else's is "not found". */
async function ownListing(locals: App.Locals, id: string) {
  const profile = await requireProfile(locals);
  const property = await getPropertyByIdOrSlug(id);
  if (!property || property.ownerId !== profile.id) error(404, translate(locals.lang, 'Property not found'));
  return { profile, property };
}

export const load: PageServerLoad = async ({ locals, params }) => {
  const [{ property }, agents] = await Promise.all([ownListing(locals, params.id), choosableAgents()]);
  return { property, agents: agents.map((a) => localizeAgent(a, locals.lang)) };
};

export const actions: Actions = {
  save: async ({ locals, params, request }) => {
    const { profile, property } = await ownListing(locals, params.id);
    const parsed = await parseListingForm(await request.formData(), profile, property);
    if (!parsed.ok) return fail(400, { error: translate(locals.lang, parsed.error) });
    await updateProperty(property.id, parsed.input);
    await deletePhotos(property.images.filter((url) => !parsed.input.images?.includes(url)));
    redirect(303, localizeHref(locals.lang, '/account/listings'));
  },
  delete: async ({ locals, params }) => {
    const { property } = await ownListing(locals, params.id);
    await deleteProperty(property.id);
    await deletePhotos(property.images);
    redirect(303, localizeHref(locals.lang, '/account/listings'));
  }
};
