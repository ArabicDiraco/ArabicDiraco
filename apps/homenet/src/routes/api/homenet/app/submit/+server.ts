import type { RequestHandler } from './$types';
import { problem, reply } from '$lib/server/appMember';
import { createProperty } from '$lib/server/homenetStore';
import { parseListingForm } from '$lib/server/listingForm';
import { requireProfile } from '$lib/server/session';

/** A new listing from the phone app. Its own address, because the country rules treat it like the /submit page. */
export const POST: RequestHandler = async ({ locals, request }) => {
  const profile = await requireProfile(locals);
  const parsed = await parseListingForm(await request.formData(), profile);
  if (!parsed.ok) return problem(locals, parsed.error);
  const created = await createProperty({ ...parsed.input, ownerId: profile.id });
  return reply({ id: created.id }, 201);
};
