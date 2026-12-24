import { existsSync, readdirSync } from 'node:fs';
import { match as corporate } from '../src/params/corporate';

/** Whether the website has a page at this address, also one like `/radio/[slug]` or `/tv/[[channel]]`. */
export function hasPage(href: string, folder = 'src/routes'): boolean {
  const [first, ...rest] = href.split(/[?#]/)[0].split('/').filter(Boolean);
  const inside = readdirSync(folder, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  const optional = inside.filter((d) => d.startsWith('[[') || d.startsWith('('));
  if (!first) return existsSync(`${folder}/+page.svelte`) || optional.some((d) => hasPage('', `${folder}/${d}`));
  return (
    inside.some((d) => (d === first || (d.startsWith('[') && (!d.endsWith('=corporate]') || corporate(first)))) && hasPage(rest.join('/'), `${folder}/${d}`)) ||
    optional.some((d) => d.startsWith('(') && hasPage(href, `${folder}/${d}`))
  );
}
