import type { RequestHandler } from './$types';
import { problem, reply } from '$lib/server/appMember';
import { saveAdvisedPermit } from '$lib/server/listingForm';
import { requireProfile } from '$lib/server/session';

/** The permit of a home that chose this member as its advisor. */
export const POST: RequestHandler = async ({ locals, params, request }) => {
  const profile = await requireProfile(locals);
  const wrong = await saveAdvisedPermit(profile, params.id, await request.formData());
  return wrong ? problem(locals, wrong.error, wrong.status) : reply({ id: params.id });
};
