import type { PageServerLoad } from './$types';
import { listCloudModels } from '$lib/server/cloudCatalog';

export const load: PageServerLoad = async ({ locals, url }) => {
  const q = url.searchParams.get('q') ?? '';
  const framework = url.searchParams.get('framework') ?? 'all';
  const models = await listCloudModels({ q, framework });
  return {
    models,
    user: locals.user ? { id: locals.user.id, role: locals.user.role, displayName: locals.user.displayName } : null
  };
};
