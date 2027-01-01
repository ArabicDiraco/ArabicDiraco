import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { cmsClient, SITE_KEY } from '$lib/server/cms';

export const load: PageServerLoad = async ({ params, fetch }) => {
  const slug = (params.slug || '').replace(/^\/+|\/+$/g, '');
  if (!slug) error(404, 'Not found');
  try {
    const page = await cmsClient(fetch).getSitePage(SITE_KEY, slug);
    if (!page) error(404, 'Not found');
    return { cmsPage: page };
  } catch {
    error(404, 'Not found');
  }
};
