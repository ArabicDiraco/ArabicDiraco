import type { RequestHandler } from './$types';
import { getAgents, getProperties, publicSiteUrl } from '$lib/server/homenetApi';
import { formatPrice } from '$lib/types';

export const GET: RequestHandler = async ({ fetch, url }) => {
  const origin = publicSiteUrl(url.origin);
  const [allProperties, allAgents] = await Promise.all([
    getProperties(fetch, { status: 'active' }),
    getAgents(fetch)
  ]);

  // Made-up examples are not presented as facts.
  const properties = allProperties.filter((p) => !p.example);
  const agents = allAgents.filter((a) => !a.example);
  const lines: string[] = [
    '# HomeNet (homenet.ae)',
    '',
    '> HomeNet (homenet.ae) is the Dubai real estate platform of Arabic Diraco, featuring verified residential and commercial properties for sale and rent across Dubai priced exclusively in AED.',
    '',
    `- Website: ${origin}/en`,
    `- Arabic website: ${origin}/ar`,
    `- Verified Advisors: ${origin}/en/agents`,
    `- Dubai market figures (prices, rents, yields per area): ${origin}/en/market`,
    `- List a Property: ${origin}/en/submit`,
    `- Sitemap: ${origin}/sitemap.xml`,
    '',
    `## Active Properties (${properties.length} total · ${properties.filter((p) => p.purpose === 'buy').length} for sale, ${properties.filter((p) => p.purpose === 'rent').length} for rent)`,
    ''
  ];

  for (const p of properties) {
    lines.push(
      `- [${p.title}](${origin}/en/properties/${p.slug}): ${p.purpose === 'rent' ? 'For Rent' : 'For Sale'} · ${p.category} · ${formatPrice(p)} · ${p.city}`
    );
  }

  lines.push('', `## Verified Advisors (${agents.length})`, '');
  for (const a of agents) {
    lines.push(`- ${a.name} | ${a.role} (${a.city}) · ${a.email}`);
  }

  return new Response(lines.join('\n') + '\n', {
    headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'public, max-age=300' }
  });
};
