import type { RequestHandler } from './$types';
import { buildLlmsMarkdown } from '$lib/server/llms';

export const GET: RequestHandler = async ({ url, locals }) => {
  const md = await buildLlmsMarkdown(url, locals, true);
  return new Response(md, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=600',
      'X-Robots-Tag': 'index, follow'
    }
  });
};
