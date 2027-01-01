import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, no, problem, SIGN_IN } from '$lib/server/cloudDoor';
import { addFileComment, deleteFileComment, listFileComments } from '$lib/server/cloudDropbox';

export const GET: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) return no(SIGN_IN, 401);
  try {
    return json({ comments: await listFileComments(locals.user, params.hash) });
  } catch (err) {
    return problem(err, 404);
  }
};

export const POST: RequestHandler = async (event) => {
  if (!event.locals.user) return no(SIGN_IN, 401);
  try {
    return json({ comment: await addFileComment(event.locals.user, event.params.hash, String((await bodyOf(event)).body ?? '')) }, { status: 201 });
  } catch (err) {
    return problem(err);
  }
};

export const DELETE: RequestHandler = async ({ params, locals, url }) => {
  if (!locals.user) return no(SIGN_IN, 401);
  try {
    await deleteFileComment(locals.user, params.hash, url.searchParams.get('id') ?? '');
    return json({ ok: true });
  } catch (err) {
    return problem(err, 404);
  }
};
