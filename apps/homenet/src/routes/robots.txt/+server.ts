import type { RequestHandler } from './$types';
import { publicSiteUrl } from '$lib/server/siteUrl';

export const GET: RequestHandler = async ({ url }) => {
  const origin = publicSiteUrl(url.origin);
  const body = [
    '# HomeNet (homenet.ae) | Dubai Real Estate',
    'User-agent: *',
    'Allow: /',
    'Disallow: /en/account',
    'Disallow: /ar/account',
    'Disallow: /api/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    `# LLMs: ${origin}/llms.txt`
  ].join('\n');

  return new Response(body, {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' }
  });
};
