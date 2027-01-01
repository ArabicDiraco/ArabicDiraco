import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getCloudDataset } from '$lib/server/cloudCatalog';

export const load: PageServerLoad = async ({ params, locals }) => {
  const dataset = await getCloudDataset(params.slug);
  if (!dataset) throw error(404, 'Dataset not found.');
  return {
    dataset,
    user: locals.user ? { id: locals.user.id, role: locals.user.role, displayName: locals.user.displayName } : null
  };
};
