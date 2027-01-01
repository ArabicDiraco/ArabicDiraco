import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { DOC_CATALOG, readDocMarkdown } from '$lib/server/crypterStore';
import { renderMarkdown } from '$lib/markdown';

export const load: PageServerLoad = async ({ params }) => {
  const loaded = readDocMarkdown(params.id);
  if (!loaded) throw error(404, 'Documentation page not found');
  const rendered = renderMarkdown(loaded.markdown);
  return {
    doc: loaded.meta,
    html: rendered.html,
    toc: rendered.toc,
    catalog: DOC_CATALOG
  };
};
