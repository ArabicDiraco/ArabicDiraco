import type { SiteAudio } from '$lib/listen';
import type { PageServerLoad } from './$types';

const PAGE = 48;

export const load: PageServerLoad = async ({ locals, url }) => {
  const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
  const genre = url.searchParams.get('genre') || undefined;
  const query = url.searchParams.get('q')?.trim() || undefined;
  const none = { items: [], totalCount: 0 };

  const [found, all] = await Promise.all([
    locals.arabicdiraco.getAudioTracks({ page, pageSize: PAGE, genre, query }).catch(() => none),
    locals.arabicdiraco.getAudioTracks({ page: 1, pageSize: 200 }).catch(() => none)
  ]);

  return {
    tracks: found.items as SiteAudio[],
    totalCount: found.totalCount,
    pages: Math.ceil(found.totalCount / PAGE),
    page,
    genre,
    query,
    genres: [...new Set(all.items.map((t) => t.genre).filter((g): g is string => !!g))]
  };
};
