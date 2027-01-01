import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { buildOpenApiSpec } from '$lib/server/openapi';

export const GET: RequestHandler = async () =>
  json(buildOpenApiSpec(), {
    headers: {
      'cache-control': 'public, max-age=300, stale-while-revalidate=3600',
      'x-api-version': 'v1'
    }
  });
