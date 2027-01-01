import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listCatalogMedia } from '$lib/server/catalog/store';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async () => {
  try {
    const media = await listCatalogMedia();
    return json(media, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return sorry(err, 'Could not load catalog media.');
  }
};
