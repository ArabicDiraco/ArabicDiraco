import type { PageServerLoad } from './$types';
import { getApiKeyByOwner, listApiLogs } from '$lib/server/crypterStore';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    return { apiKey: null, logs: [] };
  }
  return {
    apiKey: getApiKeyByOwner(locals.user.id),
    logs: listApiLogs(locals.user.id, 30)
  };
};
