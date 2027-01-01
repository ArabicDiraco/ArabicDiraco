import { readFile } from 'node:fs/promises';
import type { RequestHandler } from './$types';
import { getCatalogMediaFile } from '$lib/server/catalog/store';

/**
 * Public catalog image route under /media/catalog/<id>.<fmt>
 * Serves optimized WebP, AVIF, 360px thumb, or original product photos cleanly
 * outside /api/* so Cloudflare API rules never intercept browser <img> requests.
 */
export const GET: RequestHandler = async ({ params }) => {
  const raw = String(params.file || '').trim();
  const match = /^(med-[a-f0-9]+)(?:\.(thumb\.webp|webp|avif|orig))?$/i.exec(raw);
  if (!match) return new Response('Not found.', { status: 404 });

  const mediaId = match[1]!;
  const ext = (match[2] || 'webp').toLowerCase();
  const format = ext === 'avif' ? 'avif' : ext === 'thumb.webp' ? 'thumb' : ext === 'orig' ? 'orig' : 'webp';

  const file = await getCatalogMediaFile(mediaId, format);
  if (!file) return new Response('Media asset not found.', { status: 404 });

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
