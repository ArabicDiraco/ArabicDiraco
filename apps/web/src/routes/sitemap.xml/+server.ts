import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/public';
import type { Article } from '@arabicdiraco/sdk';
import { articleHref, type NewsItem } from '$lib/news/articleView';
import { byDate, getFeedNews } from '$lib/server/news/rss';
import { listProperties } from '$lib/server/homenetStore';

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export const GET: RequestHandler = async ({ locals, url }) => {
  const baseUrl = (env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '') || url.origin;

  const [articlesRes, feedNews, properties, podcastsRes, booksRes, stations] = await Promise.all([
    locals.arabicdiraco.getNews({ pageSize: 100 }).catch(() => ({ items: [] as Article[] })),
    getFeedNews().catch(() => [] as NewsItem[]),
    listProperties({ status: 'active' }).catch(() => []),
    locals.arabicdiraco.getPodcasts({ pageSize: 50 }).catch(() => ({ items: [] })),
    locals.arabicdiraco.getBooks({ pageSize: 50 }).catch(() => ({ items: [] })),
    locals.arabicdiraco.getRadioStations().catch(() => [])
  ]);

  const staticRoutes = [
    { path: '', priority: '1.0', changefreq: 'hourly' },
    { path: '/news', priority: '0.9', changefreq: 'hourly' },
    { path: '/markets', priority: '0.9', changefreq: 'hourly' },
    { path: '/homenet', priority: '0.9', changefreq: 'hourly' },
    { path: '/invest', priority: '0.8', changefreq: 'hourly' },
    { path: '/podcasts', priority: '0.8', changefreq: 'daily' },
    { path: '/audio', priority: '0.8', changefreq: 'daily' },
    { path: '/radio', priority: '0.8', changefreq: 'hourly' },
    { path: '/books', priority: '0.7', changefreq: 'daily' },
    { path: '/meetings', priority: '0.7', changefreq: 'daily' },
    { path: '/overview', priority: '0.7', changefreq: 'daily' },
    { path: '/app', priority: '0.6', changefreq: 'monthly' },
    { path: '/stickers', priority: '0.4', changefreq: 'monthly' },
    { path: '/privacy', priority: '0.3', changefreq: 'yearly' },
    { path: '/discover', priority: '0.7', changefreq: 'hourly' },
    { path: '/creators', priority: '0.6', changefreq: 'weekly' },
    { path: '/llms.txt', priority: '0.6', changefreq: 'hourly' },
    { path: '/llms-full.txt', priority: '0.5', changefreq: 'hourly' }
  ];

  const allArticles: NewsItem[] = [...(articlesRes.items || []), ...feedNews].sort(byDate).slice(0, 150);

  const entries: string[] = [
    ...staticRoutes.map(
      (r) => `  <url>
    <loc>${xmlEscape(`${baseUrl}${r.path}`)}</loc>
    <changefreq>${r.changefreq}</changefreq>
    <priority>${r.priority}</priority>
  </url>`
    ),
    ...properties.map(
      (p) => `  <url>
    <loc>${xmlEscape(`${baseUrl}/homenet/${p.slug}`)}</loc>
    <lastmod>${new Date(p.updatedAt || p.createdAt).toISOString()}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.85</priority>
  </url>`
    ),
    ...allArticles.map(
      (a) => `  <url>
    <loc>${xmlEscape(`${baseUrl}${articleHref(a)}`)}</loc>
    <lastmod>${new Date(a.updatedAtUtc || a.publishedAtUtc || Date.now()).toISOString()}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`
    ),
    ...(podcastsRes.items || []).map(
      (p) => `  <url>
    <loc>${xmlEscape(`${baseUrl}/podcasts/${p.slug}`)}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`
    ),
    ...(booksRes.items || []).map(
      (b) => `  <url>
    <loc>${xmlEscape(`${baseUrl}/books/${b.slug || b.id}`)}</loc>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>`
    ),
    ...(stations || []).map(
      (s) => `  <url>
    <loc>${xmlEscape(`${baseUrl}/radio/${s.slug}`)}</loc>
    <changefreq>hourly</changefreq>
    <priority>0.7</priority>
  </url>`
    )
  ];

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>`;

  return new Response(sitemapXml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=14400'
    }
  });
};
