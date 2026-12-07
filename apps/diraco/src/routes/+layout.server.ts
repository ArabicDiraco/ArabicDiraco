import type { LayoutServerLoad } from './$types';
import { cmsClient, rethrow, SITE_KEY, siteUrl } from '$lib/server/cms';

export const load: LayoutServerLoad = async ({ fetch, setHeaders }) => {
  try {
    const site = await cmsClient(fetch).getSite(SITE_KEY);
    setHeaders({ 'cache-control': 'public, max-age=60' });
    return { site, siteUrl: siteUrl() };
  } catch (err) {
    rethrow(err, 'Site');
  }
};
