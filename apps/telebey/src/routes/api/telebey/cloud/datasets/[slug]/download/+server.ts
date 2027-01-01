import type { RequestHandler } from './$types';
import { datasetDownloadPayload, recordDatasetDownload } from '$lib/server/cloudCatalog';

export const GET: RequestHandler = async ({ params }) => {
  const dataset = await recordDatasetDownload(params.slug);
  if (!dataset) return new Response('Dataset not found', { status: 404 });
  const payload = datasetDownloadPayload(dataset);
  return new Response(payload.content, {
    headers: {
      'content-type': payload.mime,
      'content-disposition': `attachment; filename="${payload.fileName}"`,
      'cache-control': 'no-store'
    }
  });
};
