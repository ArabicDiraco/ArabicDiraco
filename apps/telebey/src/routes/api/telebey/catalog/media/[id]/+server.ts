import { readFile } from 'node:fs/promises';
import type { RequestHandler } from './$types';
import { getCatalogMediaFile } from '$lib/server/catalog/store';

export const GET: RequestHandler = async ({ params, url }) => {
  const fmtParam = (url.searchParams.get('format') || url.searchParams.get('fmt') || 'webp').toLowerCase();
  const format = fmtParam === 'avif' || fmtParam === 'thumb' || fmtParam === 'orig' ? fmtParam : 'webp';
  const file = await getCatalogMediaFile(params.id, format);
  if (!file) {
    return new Response('Media asset not found.', { status: 404 });
  }
  try {
    const data = await readFile(file.path);
    return new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        'content-type': file.mime,
        'content-disposition': 'inline',
        'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
        'x-robots-tag': 'noai, noimageai',
        'cross-origin-resource-policy': 'cross-origin'
      }
    });
  } catch {
    return new Response('Media asset unreadable.', { status: 404 });
  }
};
