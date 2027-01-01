import type { PageServerLoad } from './$types';
import { fetchExplorerRecords, fetchExplorerStatus } from '$lib/server/explorerClient';
import { getApiKeyByOwner, listApiLogs } from '$lib/server/crypterStore';

export const load: PageServerLoad = async ({ locals }) => {
  const [status, recData] = await Promise.all([
    fetchExplorerStatus(),
    fetchExplorerRecords(10, 0)
  ]);
  const apiKey = locals.user ? getApiKeyByOwner(locals.user.id) : null;
  const logs = locals.user ? listApiLogs(locals.user.id, 15) : [];
  return { status, records: recData.records, apiKey, logs };
};
