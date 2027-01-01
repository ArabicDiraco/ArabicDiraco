import type { PageServerLoad } from './$types';
import { loadCmsPage } from '$lib/server/cms';

/** The page from Admin when there is one, else our own text. */
export const load: PageServerLoad = async ({ fetch, locals }) => ({ cms: await loadCmsPage(fetch, 'about', locals.lang) });
