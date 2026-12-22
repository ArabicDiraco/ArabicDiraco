import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { translate } from '$lib/i18n';
import { PROFILE_KINDS, saveProfile, type ProfileKind } from '$lib/server/accountStore';
import { requireProfile } from '$lib/server/session';
import { deletePhotos, savePhotos } from '$lib/server/uploads';

export const actions: Actions = {
  default: async ({ locals, request }) => {
    const before = await requireProfile(locals);
    const fd = await request.formData();
    const text = (name: string, max: number) => String(fd.get(name) ?? '').trim().slice(0, max);
    const wanted = String(fd.get('kind')) as ProfileKind;
    const kind = PROFILE_KINDS.includes(wanted) ? wanted : 'buyer';
    const input = {
      kind,
      displayName: text('displayName', 60),
      bio: text('bio', 600),
      phone: text('phone', 30),
      agency: text('agency', 80),
      licenceNo: text('licenceNo', 40)
    };
    const problem = (key: string) => fail(400, { error: translate(locals.lang, key) });
    if (!input.displayName) return problem('Please enter your name.');
    if (kind === 'agent' && (!input.agency || !input.licenceNo)) {
      return problem('Agents need an agency name and a RERA licence number.');
    }
    const photos = await savePhotos(fd.getAll('avatar'), 1);
    if (!photos) return problem('Please use a JPEG, PNG or WebP photo of at most 5 MB.');
    await saveProfile(locals.user!, { ...input, avatarUrl: photos[0] });
    if (photos[0]) await deletePhotos([before.avatarUrl]);
    return { saved: true };
  }
};
