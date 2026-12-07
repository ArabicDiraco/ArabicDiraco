import type { PageServerLoad } from './$types';
import { cmsClient, rethrow, SITE_KEY } from '$lib/server/cms';

export const load: PageServerLoad = async ({ fetch, params }) => {
  try {
    const entry = await cmsClient(fetch).getSiteEntry(SITE_KEY, 'news', params.slug);
    return { entry };
  } catch (err) {
    rethrow(err, 'Announcement');
  }
};
