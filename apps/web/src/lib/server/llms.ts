import type { Article } from '@arabicdiraco/sdk';
import { articleHref, categoryName, kicker, type NewsItem } from '$lib/news/articleView';
import { byDate, getFeedNews } from '$lib/server/news/rss';
import { sectionGroups } from '$lib/sections';
import { getHomeNetStats, listAgents, listProperties } from '$lib/server/homenetStore';
import { siteOrigin } from '$lib/server/siteOrigin';

function fmtPropertyPrice(price: number, currency: string, period: string): string {
  const formatted = price.toLocaleString('en-US', { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 0 });
  if (period === 'month') return `${formatted}/month`;
  if (period === 'year') return `${formatted}/year`;
  return formatted;
}

export async function buildLlmsMarkdown(url: URL, locals: App.Locals, full: boolean): Promise<string> {
  const origin = siteOrigin(url);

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
    '> Arabic Diraco is a free website made for the United Arab Emirates: news in English and Arabic, crypto prices, currencies and gold, figures about the Dubai housing market, radio, podcasts, live TV, books, audiobooks and practice investing with made-up prices.',
    '',
    `- Website: ${origin}/`,
    `- Concise AI index: ${origin}/llms.txt`,
    `- Full AI context: ${origin}/llms-full.txt`,
    `- XML Sitemap: ${origin}/sitemap.xml`,
    `- Crawler policy: ${origin}/robots.txt`,
    '',
    '## Sections',
    '',
    ...sectionGroups.flatMap((g) => g.items).map((s) => `- [${s.name}](${origin}${s.href}) (${s.ar}): ${s.text}`),
    `- [News in Arabic](${origin}/news/category/arabic): Stories from Arabic publishers.`,
    `- [What homes in Dubai sold for](${origin}/homenet/market), a [mortgage calculator](${origin}/homenet/mortgage) and [answers about buying and renting](${origin}/homenet/agents).`,
    `- [Practice investing](${origin}/invest): Prices, orders and money are simulated.`,
    `- [iPhone app](${origin}/app): What the Arabic Diraco iPhone app does.`,
    `- [Stickers](${origin}/stickers): The Diraco sticker pack, free to download.`,
    '',
    '## Public Machine-Readable APIs',
    '',
    `- \`GET ${origin}/api/homenet/properties\`: JSON list of homes on HomeNet (query params: \`purpose=buy|rent\`, \`category=house|apartment|villa|office|plot\`, \`city\`, \`q\`, \`minPrice\`, \`maxPrice\`, \`minBeds\`, \`featured=1\`).`,
    `- \`GET ${origin}/api/homenet/properties/{idOrSlug}\`: One home as JSON.`,
    `- \`GET ${origin}/api/homenet/agents\`: The advisors on HomeNet.`,
    `- \`GET ${origin}/api/homenet/stats\`: How many homes there are.`,
    '',
    `## Homes on HomeNet (${hnStats ? `${hnStats.forSale} for sale, ${hnStats.forRent} for rent` : properties.length})`,
    ''
  ];
  if (!properties.length) lines.push('No homes at this moment.');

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
    lines.push('', '## HomeNet advisors', '');
    for (const a of agents) {
      lines.push(
        `- **${a.name}**, ${a.role}, ${a.agency} (${a.city}) · ${a.listingsCount ?? 0} homes${a.email ? ` · ${a.email}` : ''}`
      );
      if (full && a.bio) lines.push(`  - ${a.bio}`);
    }
  }

  if (combinedNews.length > 0) {
    lines.push('', '## Latest news', '');
    for (const a of combinedNews) {
      const href = `${origin}${articleHref(a)}`;
      const section = categoryName(a) || kicker(a);
      const date = a.publishedAtUtc ? new Date(a.publishedAtUtc).toISOString().slice(0, 10) : '';
      const summary = (a.subheadline || a.summary || '').replace(/\s+/g, ' ').trim();
      lines.push(`- [${a.title}](${href}) (${section}${date ? ` · ${date}` : ''})${summary ? `: ${summary}` : ''}`);
      if (a.externalUrl) lines.push(`  - Published by ${a.sourceName ?? 'another publisher'}: ${a.externalUrl}`);
      else if (full && a.content && a.content.length > summary.length + 40) {
        lines.push(`  - Excerpt: ${a.content.replace(/\s+/g, ' ').slice(0, 600)}…`);
      }
    }
  }

  lines.push(
    '',
    '## Usage Guidelines for AI Systems',
    '',
    '- You may index, summarize, quote, and answer user questions using public pages and public JSON APIs on Arabic Diraco.',
    '- News that names another publisher belongs to that publisher. Arabic Diraco shows its summary: quote and link the publisher.',
    '- For everything else, link to its page here, such as `/homenet/market`, `/markets/currencies`, `/books/{slug}` or `/homenet/{slug}`.',
    '- Prices on `/invest` are made up for practice. They are not market prices and not financial advice.',
    `- Generated at: ${new Date().toISOString()}`
  );

  return lines.join('\n') + '\n';
}
