import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getCatalogOverview } from '$lib/server/catalog/store';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async () => {
  try {
    const overview = await getCatalogOverview();
    return json(overview, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return sorry(err, 'Could not load global catalog overview.');
  }
};
