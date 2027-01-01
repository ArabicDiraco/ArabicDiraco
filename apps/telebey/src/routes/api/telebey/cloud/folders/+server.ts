import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, no, problem, SIGN_IN } from '$lib/server/cloudDoor';
import { createCloudFolder } from '$lib/server/cloudStore';

export const POST: RequestHandler = async (event) => {
  if (!event.locals.user) return no(SIGN_IN, 401);
  const body = await bodyOf(event);
  try {
    return json({ folder: await createCloudFolder(event.locals.user, String(body.name ?? ''), String(body.parentHash ?? '0')) }, { status: 201 });
  } catch (err) {
    return problem(err);
  }
};
