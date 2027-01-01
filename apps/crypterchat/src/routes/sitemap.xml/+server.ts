import type { RequestHandler } from './$types';
import { siteUrl } from '$lib/server/authenticSession';
import {
  DOC_CATALOG,
  listBlogPosts,
  listCaseStudies,
  listCommunityPosts
} from '$lib/server/crypterStore';

export const GET: RequestHandler = () => {
  const base = siteUrl();
  const staticPaths = [
    '/',
    '/explorer',
    '/privacy',
    '/chatscan',
    '/api/key',
    '/server',
    '/docs',
    '/blog',
    '/community',
    '/login'
  ];

  const dynamicPaths = [
    ...DOC_CATALOG.map((d) => `/docs/cc/${d.id}`),
    ...listBlogPosts().map((p) => `/blog/${p.slug}`),
    ...listCommunityPosts().map((p) => `/community/posts/${p.slug}`),
    ...listCaseStudies().map((c) => `/Who/document/${c.id}`)
  ];

  const urls = [...staticPaths, ...dynamicPaths]
    .map((p) => `  <url><loc>${base}${p}</loc></url>`)
    .join('\n');

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { 'content-type': 'application/xml; charset=utf-8' } }
  );
};
