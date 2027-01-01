import type { RequestHandler } from './$types';
import { siteUrl } from '$lib/server/authenticSession';

export const GET: RequestHandler = () => {
  const base = siteUrl();
  return new Response(
    `User-agent: *\nAllow: /\nDisallow: /api/wallet/\nDisallow: /authentic/\n\nSitemap: ${base}/sitemap.xml\n# AI & LLM documentation index\n# ${base}/llms.txt\n`,
    {
      headers: { 'content-type': 'text/plain; charset=utf-8' }
    }
  );
};
