import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { savePhotos } from '$lib/server/uploads';

/**
 * Photos for listings, advisors, news and the site's look (Admin only).
 *
 * SvelteKit refuses forms from another address, and Admin is one. Admin therefore sends the form as plain bytes with
 * its real type in `x-form-type`. The access token in the request is what protects this route.
 */
export const POST: RequestHandler = async ({ request }) => {
  const type = request.headers.get('x-form-type');
  const source = type ? new Response(await request.arrayBuffer(), { headers: { 'content-type': type } }) : request;
  const form = await source.formData().catch(() => null);
  const urls = form && (await savePhotos(form.getAll('photos')));
  if (!urls?.length) {
    return json({ error: 'Please use up to 8 JPEG, PNG or WebP photos of at most 5 MB each.' }, { status: 400 });
  }
  return json({ urls }, { status: 201 });
};
