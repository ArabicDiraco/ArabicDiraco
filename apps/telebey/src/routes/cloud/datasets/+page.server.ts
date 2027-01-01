import type { PageServerLoad } from './$types';
import { listCloudDatasets } from '$lib/server/cloudCatalog';

export const load: PageServerLoad = async ({ locals, url }) => {
  const q = url.searchParams.get('q') ?? '';
  const source = url.searchParams.get('source') ?? 'all';
  const datasets = await listCloudDatasets({ q, source });
  return {
    datasets,
    user: locals.user ? { id: locals.user.id, role: locals.user.role, displayName: locals.user.displayName } : null
  };
};
