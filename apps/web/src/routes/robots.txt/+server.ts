import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/public';

function siteOrigin(url: URL): string {
  const configured = (env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  return configured || url.origin;
}

const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-Web',
  'anthropic-ai',
  'Googlebot',
  'Google-Extended',
  'PerplexityBot',
  'Perplexity-User',
  'Applebot',
  'Applebot-Extended',
  'Bingbot',
  'DuckAssistBot',
  'Meta-ExternalAgent',
  'CCBot',
  'cohere-ai'
];

const RULES = [
  'Allow: /',
  'Allow: /llms.txt',
  'Allow: /llms-full.txt',
  'Allow: /llm.txt',
  'Allow: /sitemap.xml',
  'Allow: /api/homenet/properties',
  'Allow: /api/homenet/agents',
  'Allow: /api/homenet/stats',
  'Disallow: /auth',
  'Disallow: /authentic/',
  'Disallow: /login',
  'Disallow: /register',
  'Disallow: /settings/',
  'Disallow: /profile/',
  'Disallow: /saved',
  'Disallow: /messages',
  'Disallow: /api/auth/',
  'Disallow: /api/social/',
  'Disallow: /api/invest/',
  'Disallow: /api/homenet/leads',
  'Disallow: /api/homenet/favorites'
].join('\n');

export const GET: RequestHandler = async ({ url }) => {
  const origin = siteOrigin(url);

  const blocks = [
    '# Arabic Diraco — Search & AI Crawler Policy',
    `# AI documentation: ${origin}/llms.txt`,
    `# Full AI context: ${origin}/llms-full.txt`,
    '',
    'User-agent: *',
    RULES,
    '',
    ...AI_CRAWLERS.flatMap((bot) => [`User-agent: ${bot}`, RULES, '']),
    `Sitemap: ${origin}/sitemap.xml`,
    `Llms-Txt: ${origin}/llms.txt`
  ];

  return new Response(blocks.join('\n') + '\n', {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    }
  });
};
