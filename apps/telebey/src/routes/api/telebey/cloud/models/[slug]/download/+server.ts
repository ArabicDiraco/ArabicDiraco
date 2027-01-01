import type { RequestHandler } from './$types';
import { buildModelCardMarkdown, recordModelDownload } from '$lib/server/cloudCatalog';

export const GET: RequestHandler = async ({ params }) => {
  const model = await recordModelDownload(params.slug);
  if (!model) return new Response('Model not found', { status: 404 });
  const md = buildModelCardMarkdown(model);
  return new Response(md, {
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'content-disposition': `attachment; filename="${model.slug}-model-card.md"`,
      'cache-control': 'no-store'
    }
  });
};
