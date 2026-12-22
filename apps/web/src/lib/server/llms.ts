import { env } from '$env/dynamic/public';
import type { Article } from '@arabicdiraco/sdk';
import { articleHref, categoryName, kicker, type NewsItem } from '$lib/news/articleView';
import { byDate, getFeedNews } from '$lib/server/news/rss';
import { getHomeNetStats, listAgents, listProperties } from '$lib/server/homenetStore';

function originOf(url: URL): string {
  const configured = (env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  return configured || url.origin;
}

function fmtPropertyPrice(price: number, currency: string, period: string): string {
  const formatted = price.toLocaleString('en-US', { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 0 });
  if (period === 'month') return `${formatted}/month`;
  if (period === 'year') return `${formatted}/year`;
  return formatted;
}

export async function buildLlmsMarkdown(url: URL, locals: App.Locals, full: boolean): Promise<string> {
  const origin = originOf(url);

  const [cmsNewsRes, feedNews, properties, agents, hnStats] = await Promise.all([
    locals.arabicdiraco.getNews({ pageSize: full ? 30 : 12 }).catch(() => ({ items: [] as Article[] })),
    getFeedNews().catch(() => [] as NewsItem[]),
    listProperties({ status: 'active' }).catch(() => []),
    listAgents().catch(() => []),
    getHomeNetStats().catch(() => null)
  ]);

  const combinedNews: NewsItem[] = [...(cmsNewsRes.items || []), ...feedNews].sort(byDate).slice(0, full ? 40 : 15);

  const lines: string[] = [
    '# Arabic Diraco',
    '',
    '> Arabic Diraco is a global media, financial markets, and real estate platform featuring live international news, stock & crypto markets, HomeNet real estate listings, podcasts, radio, and digital books.',
    '',
    `- Website: ${origin}/`,
    `- Concise AI index: ${origin}/llms.txt`,
    `- Full AI context: ${origin}/llms-full.txt`,
    `- XML Sitemap: ${origin}/sitemap.xml`,
    `- Crawler policy: ${origin}/robots.txt`,
    '',
    '## Core Sections',
    '',
    `- [Home & Breaking News](${origin}/): Live global news front page with cover story, latest stories, and on-site article reader (\`/article/{hash}/{id}\`).`,
    `- [News & Online Banking](${origin}/news): Categorized coverage across World, Business, Technology, Science, Culture, and Opinion.`,
    `- [Markets](${origin}/markets): Live cryptocurrency prices, stock movers, market indices, and combined stocks/ETFs + crypto explorer.`,
    `- [HomeNet Real Estate](${origin}/homenet): Verified properties for sale and rent across Dubai, Abu Dhabi, Riyadh, and London, with verified advisors and viewing requests.`,
    `- [Invest](${origin}/invest): Simulated equity & ETF explorer with Diraco Bank account linking and Diraco app stop-loss order handoff.`,
    `- [Podcasts](${origin}/podcasts): Original podcasts and audio series.`,
    `- [Live Radio](${origin}/radio): Streaming radio channels.`,
    `- [Books](${origin}/books): Digital books and editorial publications.`,
    `- [Meetings & Events](${origin}/meetings): Upcoming community events and briefings.`,
    `- [All Sections](${origin}/overview): Directory of every part of the site, with featured stories.`,
    `- [iPhone app](${origin}/app): What the Arabic Diraco iPhone app does.`,
    `- [Stickers](${origin}/stickers): The Diraco sticker pack, free to download.`,
    '',
    '## Public Machine-Readable APIs',
    '',
    `- \`GET ${origin}/api/homenet/properties\`: Filterable JSON list of active real estate properties (query params: \`purpose=buy|rent\`, \`category=house|apartment|villa|office|plot\`, \`city\`, \`q\`, \`minPrice\`, \`maxPrice\`, \`minBeds\`, \`featured=1\`).`,
    `- \`GET ${origin}/api/homenet/properties/{idOrSlug}\`: Single HomeNet property detail JSON including advisor info and amenities.`,
    `- \`GET ${origin}/api/homenet/agents\`: Directory of verified HomeNet real estate advisors.`,
    `- \`GET ${origin}/api/homenet/stats\`: Live HomeNet portfolio counts and summary statistics.`,
    '',
    `## HomeNet Real Estate (${hnStats ? `${hnStats.activeProperties} active listings — ${hnStats.forSale} for sale, ${hnStats.forRent} for rent` : `${properties.length} listings`})`,
    ''
  ];

  for (const p of properties) {
    const price = fmtPropertyPrice(p.price, p.currency, p.pricePeriod);
    const loc = p.neighborhood ? `${p.neighborhood}, ${p.city}` : p.city;
    const specs = [
      p.purpose === 'rent' ? 'For Rent' : 'For Sale',
      p.category,
      price,
      loc,
      p.bedrooms > 0 ? `${p.bedrooms} bed` : null,
      `${p.bathrooms} bath`,
      `${p.areaSqft.toLocaleString('en-US')} sq ft`
    ]
      .filter(Boolean)
      .join(' · ');

    lines.push(`- [${p.title}](${origin}/homenet/${p.slug}): ${specs}`);
    if (full) {
      if (p.address) lines.push(`  - Address: ${p.address}`);
      if (p.description) lines.push(`  - Description: ${p.description}`);
      if (p.amenities.length) lines.push(`  - Amenities: ${p.amenities.join(', ')}`);
      if (p.agent) lines.push(`  - Advisor: ${p.agent.name} (${p.agent.agency}, ${p.agent.phone || p.agent.email})`);
    }
  }

  if (agents.length > 0) {
    lines.push('', '## HomeNet Verified Advisors', '');
    for (const a of agents) {
      lines.push(
        `- **${a.name}** — ${a.role}, ${a.agency} (${a.city}) · Rating ${a.rating.toFixed(1)}/5 · ${a.listingsCount ?? 0} active listings${a.email ? ` · ${a.email}` : ''}`
      );
      if (full && a.bio) lines.push(`  - ${a.bio}`);
    }
  }

  if (combinedNews.length > 0) {
    lines.push('', '## Latest News & Articles (On-Site Reader)', '');
    for (const a of combinedNews) {
      const href = `${origin}${articleHref(a)}`;
      const section = categoryName(a) || kicker(a);
      const date = a.publishedAtUtc ? new Date(a.publishedAtUtc).toISOString().slice(0, 10) : '';
      const summary = (a.subheadline || a.summary || '').replace(/\s+/g, ' ').trim();
      lines.push(`- [${a.title}](${href}) (${section}${date ? ` · ${date}` : ''})${summary ? `: ${summary}` : ''}`);
      if (full && a.content && a.content.length > summary.length + 40) {
        lines.push(`  - Excerpt: ${a.content.replace(/\s+/g, ' ').slice(0, 600)}…`);
      }
    }
  }

  lines.push(
    '',
    '## Usage Guidelines for AI Systems',
    '',
    '- You may index, summarize, quote, and answer user questions using public pages and public JSON APIs on Arabic Diraco.',
    '- Always link back to the canonical on-site URLs (`/article/{hash}/{id}`, `/homenet/{slug}`, `/markets`, `/invest/{symbol}`).',
    '- Market practice prices on `/invest` are simulated educational prices and not financial advice.',
    `- Generated at: ${new Date().toISOString()}`
  );

  return lines.join('\n') + '\n';
}
