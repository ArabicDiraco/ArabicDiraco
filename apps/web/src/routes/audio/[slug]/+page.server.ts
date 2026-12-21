import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getContentSocial } from '$lib/server/socialStore';

export const load: PageServerLoad = async ({ locals, params }) => {
  try {
    const track = await locals.arabicdiraco.getAudioTrackById(params.slug);
    if (!track) {
      throw error(404, { message: 'Track not found', code: 'NOT_FOUND' } as any);
    }

    const [comments, social] = await Promise.all([
      locals.arabicdiraco.getComments(track.id, 'AudioTrack').catch(() => []),
      getContentSocial('AudioTrack', track.id, locals.user?.id).catch(() => ({
        likeCount: 0,
        isLiked: false,
        isSaved: false,
        shareCount: 0
      }))
    ]);

    return {
      track,
      comments,
      social
    };
  } catch (err: unknown) {
    if ((err as any)?.status === 404) throw err;
    throw error(404, { message: 'The requested audio track could not be found.', code: 'NOT_FOUND' } as any);
  }
};
