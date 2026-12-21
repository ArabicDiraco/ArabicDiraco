import type { PageServerLoad } from './$types';
import { assetSuggestions } from '$lib/server/search/suggest';
import { getFeedNews } from '$lib/server/news/rss';
import { listMeetings } from '$lib/server/meetings/store';
import { listProperties } from '$lib/server/homenetStore';
import { isUpcoming } from '$lib/meetings/types';
import { norm } from '$lib/search/types';

export const load: PageServerLoad = async ({ locals, url }) => {
  const query = url.searchParams.get('q')?.trim().slice(0, 100) || '';
  const type = url.searchParams.get('type') || undefined;
  const page = parseInt(url.searchParams.get('page') || '1', 10);

  if (!query) {
    return { query: '', type, results: null, assets: [], properties: [], feed: [], meetings: [] };
  }

  const nq = norm(query);
  const tokens = nq.split(' ').filter(Boolean);
  const genericRealEstate = /^(homenet|home|homes|real\s*estate|property|properties|vastgoed|huis|huizen)$/.test(nq);

  const [results, assets, properties, feed, meetings] = await Promise.all([
    locals.arabicdiraco.search(query, type, page).catch(() => ({
      query,
      articles: [],
      podcasts: [],
      episodes: [],
      audio: [],
      books: [],
      creators: [],
      radio: []
    })),
    type ? [] : assetSuggestions(query, 8, 4000),
    type && type !== 'HomeNet'
      ? []
      : listProperties({ status: 'active' })
          .then((all) =>
            genericRealEstate
              ? all
              : all.filter((p) => {
                  const hay = norm(
                    `${p.title} ${p.city} ${p.neighborhood} ${p.address} ${p.category} ${p.purpose === 'rent' ? 'rent for rent huur' : 'buy sale for sale koop'} ${p.description} ${p.amenities.join(' ')} ${p.agent?.name ?? ''}`
                  );
                  return tokens.every((t) => hay.includes(t));
                })
          )
          .then((l) => l.slice(0, 9))
          .catch(() => []),
    type && type !== 'Article' ? [] : getFeedNews({ query }).then((l) => l.slice(0, 9)).catch(() => []),
    type
      ? []
      : listMeetings()
          .then((all) => all.filter((m) => norm(`${m.name} ${m.city ?? ''} ${m.venue ?? ''} ${m.organizer ?? ''}`).includes(nq)))
          .then((l) => l.sort((a, b) => Number(isUpcoming(b)) - Number(isUpcoming(a))).slice(0, 6))
          .catch(() => [])
  ]);

  return { query, type, results, assets, properties, feed, meetings };
};
