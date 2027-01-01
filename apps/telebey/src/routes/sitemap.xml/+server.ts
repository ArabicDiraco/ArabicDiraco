import type { RequestHandler } from './$types';
import { LANGS, localise } from '$lib/i18n/paths';
import { slugOf } from '$lib/countries';
import { siteUrl } from '$lib/server/authenticSession';
import { CATALOG_CATEGORIES, STOREFRONT_CATEGORY_GROUPS } from '$lib/server/catalog/categories';
import { listStorefrontBrandSummary, listStorefrontProducts } from '$lib/server/catalog/storefront';
import { listCountries } from '$lib/server/telebeySiteStore';

const PAGES = ['/', '/plans', '/countries', '/homenet', '/cloud', '/authic', '/shop', '/categories', '/brands', '/sitemap', '/business', '/community', '/stickers', '/app', '/about', '/help', '/mail', '/activate', '/esim', '/find-store', '/legal', '/terms', '/privacy', '/cookies', '/license'];

export const GET: RequestHandler = async () => {
  const [countries, products, brands] = await Promise.all([
    listCountries(false),
    listStorefrontProducts({ publishedOnly: true }),
    listStorefrontBrandSummary()
  ]);
  const localisedPaths = [
    ...PAGES,
    ...new Set(countries.map((c) => `/countries/${slugOf(c.name)}`)),
    ...STOREFRONT_CATEGORY_GROUPS.map((g) => `/categories/${g.slug}`),
    ...CATALOG_CATEGORIES.map((c) => `/categories/${c.slug}`),
    ...brands.map((b) => `/brands/${b.slug}`)
  ];
  const uniqueLocalised = Array.from(new Set(localisedPaths));
  const locUrls = uniqueLocalised.flatMap((p) => LANGS.map((lang) => `  <url><loc>${siteUrl()}${localise(p, lang)}</loc></url>`));
  // Canonical SEO product URLs (only published & commercially valid products)
  const productUrls = products.map((p) => `  <url><loc>${siteUrl()}${p.productPath}</loc></url>`);
  const urls = [...locUrls, ...productUrls].join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { 'content-type': 'application/xml; charset=utf-8' } }
  );
};
