import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getCloudModel } from '$lib/server/cloudCatalog';

export const load: PageServerLoad = async ({ params, locals }) => {
  const model = await getCloudModel(params.slug);
  if (!model) throw error(404, 'AI model not found.');
  return {
    model,
    user: locals.user ? { id: locals.user.id, role: locals.user.role, displayName: locals.user.displayName } : null
  };
};
