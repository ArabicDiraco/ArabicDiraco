import type { RequestHandler } from './$types';
import { listAgents, listProperties } from '$lib/server/homenetStore';
import { publicSiteUrl } from '$lib/server/siteUrl';
import { formatPrice } from '$lib/types';

export const GET: RequestHandler = async ({ url }) => {
  const origin = publicSiteUrl(url.origin);
  const [allProperties, allAgents] = await Promise.all([listProperties(), listAgents()]);

  // Made-up examples are not presented as facts.
  const properties = allProperties.filter((p) => !p.example);
  const agents = allAgents.filter((a) => !a.example);
  const lines: string[] = [
    '# HomeNet (homenet.ae)',
    '',
    '> HomeNet (homenet.ae) is the Dubai real estate platform of Arabic Diraco, with homes and offices for sale and for rent in Dubai, priced in AED. HomeNet checks every home and its advertising permit before it goes online.',
    '',
    `- Website: ${origin}/en`,
    `- Arabic website: ${origin}/ar`,
    `- Advisors and help: ${origin}/en/agents`,
    `- Dubai market figures (prices, rents, yields per area): ${origin}/en/market`,
    `- List a Property: ${origin}/en/submit`,
    `- Sitemap: ${origin}/sitemap.xml`,
    '',
    `## Active Properties (${properties.length} total · ${properties.filter((p) => p.purpose === 'buy').length} for sale, ${properties.filter((p) => p.purpose === 'rent').length} for rent)`,
    ''
  ];

  for (const p of properties) {
    lines.push(
      `- [${p.title}](${origin}/en/properties/${p.slug}): ${p.purpose === 'rent' ? 'For Rent' : 'For Sale'} · ${p.category} · ${formatPrice(p)} · ${p.city} · permit ${p.permitNo}`
    );
  }

  lines.push('', `## Advisors (${agents.length})`, '');
  for (const a of agents) {
    lines.push(`- [${a.name}](${origin}/en/agents/${a.id}): ${[a.role, a.agency, a.city].filter(Boolean).join(' · ')}`);
  }

  return new Response(lines.join('\n') + '\n', {
    headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'public, max-age=300' }
  });
};
