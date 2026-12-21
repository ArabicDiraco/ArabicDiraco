import { redirect } from '@sveltejs/kit';

/** Old address of the Personal page. */
export const load = () => {
  redirect(301, '/personal');
};
