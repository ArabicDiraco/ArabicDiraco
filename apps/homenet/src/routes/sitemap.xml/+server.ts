import type { RequestHandler } from './$types';
import { getProperties, publicSiteUrl } from '$lib/server/homenetApi';
import { LANGS } from '$lib/i18n';

export const GET: RequestHandler = async ({ fetch, url }) => {
  const origin = publicSiteUrl(url.origin);
  const properties = await getProperties(fetch, { status: 'active' });

  const paths = [
    '',
    '/agents',
    '/market',
    '/mortgage',
    '/news',
    '/submit',
    ...properties.filter((p) => !p.example).map((p) => `/properties/${p.slug}`)
  ];
  const alternates = (path: string) =>
    LANGS.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${origin}/${l}${path}"/>`).join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${paths
  .flatMap((path) => LANGS.map((l) => `  <url><loc>${origin}/${l}${path}</loc>${alternates(path)}</url>`))
  .join('\n')}
</urlset>
`;

  return new Response(xml, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600' }
  });
};
