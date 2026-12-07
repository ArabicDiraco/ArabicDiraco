import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
  try {
    const station = await locals.arabicdiraco.getRadioStationBySlugOrId(params.slug);
    if (!station) {
      throw error(404, { message: 'Radio station not found', code: 'NOT_FOUND' } as any);
    }
    return { station };
  } catch (err: unknown) {
    if ((err as any)?.status === 404) throw err;
    throw error(404, { message: 'The requested radio station could not be found.', code: 'NOT_FOUND' } as any);
  }
};
