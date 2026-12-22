import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { loadCmsPage } from '$lib/server/cms';
import { translate } from '$lib/i18n';

export const load: PageServerLoad = async ({ fetch, params, locals }) => {
  const slug = (params.slug || '').replace(/^\/+|\/+$/g, '');
  if (!slug) throw error(404, translate(locals.lang, 'Page not found'));
  const cms = await loadCmsPage(fetch, slug, locals.lang);
  if (!cms) throw error(404, translate(locals.lang, 'Page not found'));
  return cms;
};
