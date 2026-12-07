import type { RequestHandler } from './$types';
import { cmsClient, SITE_KEY, siteUrl } from '$lib/server/cms';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const GET: RequestHandler = async ({ fetch, url }) => {
  const client = cmsClient(fetch);
  const base = siteUrl() || url.origin;
  const [pages, divisions, news] = await Promise.all([
    client.getSitePages(SITE_KEY).catch(() => []),
    client.getSiteEntries(SITE_KEY, { collection: 'divisions' }).catch(() => []),
    client.getSiteEntries(SITE_KEY, { collection: 'news' }).catch(() => [])
  ]);

  const items = [
    ...pages.map((p) => ({ loc: p.slug === 'home' ? '/' : `/${p.slug}`, lastmod: p.updatedAtUtc })),
    ...divisions.map((d) => ({ loc: `/businesses/${d.slug}`, lastmod: d.updatedAtUtc })),
    ...news.map((n) => ({ loc: `/news/${n.slug}`, lastmod: n.updatedAtUtc }))
  ];

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items
  .map((i) => `  <url><loc>${escape(base + i.loc)}</loc>${i.lastmod ? `<lastmod>${i.lastmod.slice(0, 10)}</lastmod>` : ''}</url>`)
  .join('\n')}
</urlset>`;

  return new Response(body, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }
  });
};
