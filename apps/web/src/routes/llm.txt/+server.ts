import type { RequestHandler } from './$types';
import { buildLlmsMarkdown } from '$lib/server/llms';

/** Alias for `/llms.txt` so both `/llm.txt` and `/llms.txt` work seamlessly. */
export const GET: RequestHandler = async ({ url, locals }) => {
  const md = await buildLlmsMarkdown(url, locals, false);
  return new Response(md, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=600',
      'X-Robots-Tag': 'index, follow'
    }
  });
};
