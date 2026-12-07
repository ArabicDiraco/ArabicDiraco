import type { PageServerLoad } from './$types';
import { cmsClient, rethrow, SITE_KEY } from '$lib/server/cms';
import { searchSite } from '$lib/search';

export const load: PageServerLoad = async ({ url, fetch }) => {
  const query = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
  if (!query) return { query, results: [] };

  try {
    const client = cmsClient(fetch);
    const [pages, entries] = await Promise.all([client.getSitePages(SITE_KEY), client.getSiteEntries(SITE_KEY)]);
    return { query, results: searchSite(query, pages, entries) };
  } catch (err) {
    rethrow(err, 'Search');
  }
};
