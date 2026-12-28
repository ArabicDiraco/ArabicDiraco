import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { ContentType, SavedItem } from '@arabicdiraco/sdk';
import { listSavedItems, removeSavedByIdOrContent } from '$lib/server/socialStore';

export const load: PageServerLoad = async ({ locals, url }) => {
  const type = (url.searchParams.get('type') as ContentType) || undefined;
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  // Without an account they are in the visitor's browser, and the page fills itself in.
  if (!locals.user) return { onDevice: true, savedItems: [] as SavedItem[], totalCount: 0, currentPage: 1, selectedType: type };

  const [localSaved, apiSaved] = await Promise.all([
    listSavedItems(locals.user.id, type, page, 24).catch(() => ({ items: [], totalCount: 0 })),
    locals.accessToken
      ? locals.arabicdiraco.getSavedItems(type, page, 24).catch(() => ({ items: [], totalCount: 0 }))
      : Promise.resolve({ items: [], totalCount: 0 })
  ]);

  const seen = new Set(localSaved.items.map((i) => `${i.contentType}:${i.contentId}`));
  const merged = [
    ...localSaved.items,
    ...apiSaved.items.filter((i) => !seen.has(`${i.contentType}:${i.contentId}`))
  ];

  return {
    onDevice: false,
    savedItems: merged,
    totalCount: Math.max(localSaved.totalCount, merged.length),
    currentPage: page,
    selectedType: type
  };
};

export const actions: Actions = {
  remove: async ({ request, locals }) => {
    if (!locals.user) {
      return fail(401, { error: 'Unauthorized' });
    }

    const formData = await request.formData();
    const id = formData.get('id')?.toString();

    if (!id) {
      return fail(400, { error: 'Missing saved item id' });
    }

    try {
      await removeSavedByIdOrContent(locals.user.id, id);
      if (locals.accessToken) {
        await locals.arabicdiraco.removeSavedItem(id).catch(() => {});
      }
      return { success: true };
    } catch {
      return fail(500, { error: 'Failed to remove saved item' });
    }
  }
};
