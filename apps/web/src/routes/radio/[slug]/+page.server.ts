import { error } from '@sveltejs/kit';
import type { SiteStation } from '$lib/listen';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
  const [station, all] = await Promise.all([
    locals.arabicdiraco.getRadioStationBySlugOrId(params.slug).catch(() => null) as Promise<SiteStation | null>,
    locals.arabicdiraco.getRadioStations().catch(() => []) as Promise<SiteStation[]>
  ]);
  // Our API finds a station by its id only.
  const found = station ?? all.find((s) => s.slug === params.slug);
  if (!found) error(404, 'We don’t have this station.');

  const like = (s: SiteStation) => (s.genre === found.genre ? 2 : 0) + (s.country === found.country ? 1 : 0);
  const others = all
    .filter((s) => s.id !== found.id)
    .sort((a, b) => like(b) - like(a))
    .slice(0, 6);
  return { station: found, others };
};
