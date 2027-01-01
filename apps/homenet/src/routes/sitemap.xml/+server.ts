import type { RequestHandler } from './$types';
import { LANGS } from '$lib/i18n';
import { listAgents, listNews, listProperties } from '$lib/server/homenetStore';
import { publicSiteUrl } from '$lib/server/siteUrl';

const PAGES = ['', '/agents', '/market', '/mortgage', '/news', '/submit', '/about', '/contact', '/privacy', '/terms'];

export const GET: RequestHandler = async ({ url }) => {
  const origin = publicSiteUrl(url.origin);
  const [homes, agents, news] = await Promise.all([listProperties(), listAgents(), listNews()]);
  const real = <T extends { example?: boolean }>(items: T[]) => items.filter((item) => !item.example);
  const day = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : '');

  const pages: { path: string; changed?: string }[] = [
    ...PAGES.map((path) => ({ path })),
    ...real(homes).map((p) => ({ path: `/properties/${p.slug}`, changed: day(p.updatedAt) })),
    ...real(agents).map((a) => ({ path: `/agents/${a.id}` })),
    ...real(news).map((n) => ({ path: `/news/${n.slug}`, changed: day(n.publishedAt) }))
  ];
  const alternates = (path: string) =>
    LANGS.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${origin}/${l}${path}"/>`).join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${pages
  .flatMap(({ path, changed }) =>
    LANGS.map(
      (l) =>
        `  <url><loc>${origin}/${l}${path}</loc>${changed ? `<lastmod>${changed}</lastmod>` : ''}${alternates(path)}</url>`
    )
  )
  .join('\n')}
</urlset>
`;

  return new Response(xml, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600' }
  });
};
