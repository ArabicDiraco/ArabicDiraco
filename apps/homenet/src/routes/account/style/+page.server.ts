import type { Actions } from './$types';
import { parseHomeStyle } from '$lib/homeStyle';
import { saveHomeStyle } from '$lib/server/accountStore';
import { requireProfile } from '$lib/server/session';

export const actions: Actions = {
  save: async ({ locals, request }) => {
    const profile = await requireProfile(locals);
    const fd = await request.formData();
    const style = parseHomeStyle({
      ...Object.fromEntries(['theme', 'banner', 'title', 'corners', 'tab'].map((key) => [key, fd.get(key)])),
      shortcuts: fd.get('shortcuts') === 'on',
      sections: fd.getAll('sections')
    });
    await saveHomeStyle(profile.id, style);
    return { saved: true };
  },
  reset: async ({ locals }) => {
    await saveHomeStyle((await requireProfile(locals)).id, null);
    return { saved: true };
  }
};
