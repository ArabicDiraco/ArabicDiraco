import type { RequestHandler } from './$types';
import { siteUrl } from '$lib/server/authenticSession';

const AI_BOTS = [
  'GPTBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'ClaudeBot',
  'Claude-Web',
  'anthropic-ai',
  'Google-Extended',
  'CCBot',
  'Bytespider',
  'PerplexityBot',
  'Amazonbot',
  'Meta-ExternalAgent',
  'FacebookBot',
  'Applebot-Extended',
  'Diffbot',
  'cohere-ai',
  'Omgilibot',
  'Scrapy',
  'img2dataset',
  'Timpibot',
  'Webzio-Extended',
  'YouBot'
];

export const GET: RequestHandler = () => {
  const aiBlocks = AI_BOTS.map((bot) => `User-agent: ${bot}\nDisallow: /\n`).join('\n');
  const body = [
    aiBlocks,
    'User-agent: Googlebot-Image',
    'Disallow: /brand/',
    'Disallow: /photos/',
    'Disallow: /scenes/',
    'Disallow: /stickers/',
    'Disallow: /app/',
    'Disallow: /products/',
    'Disallow: /film/',
    'Disallow: /media/',
    '',
    'User-agent: *',
    'Disallow: /api/',
    'Disallow: /authentic/',
    'Disallow: /brand/',
    'Disallow: /photos/',
    'Disallow: /scenes/',
    'Disallow: /stickers/',
    'Disallow: /app/',
    'Disallow: /products/',
    'Disallow: /film/',
    'Disallow: /media/',
    'Disallow: /en/account',
    'Disallow: /ar/account',
    '',
    `Sitemap: ${siteUrl()}/sitemap.xml`,
    ''
  ].join('\n');

  return new Response(body, {
    headers: { 'content-type': 'text/plain; charset=utf-8' }
  });
};
