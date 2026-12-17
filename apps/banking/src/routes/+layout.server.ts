import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => ({
  lang: locals.lang,
  theme: locals.theme,
  user: locals.user
});
