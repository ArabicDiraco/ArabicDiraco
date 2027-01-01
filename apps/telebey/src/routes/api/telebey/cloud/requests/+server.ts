import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, cloudUser, no, problem, SIGN_IN, text } from '$lib/server/cloudDoor';
import { createFileRequest, deleteFileRequest, listFileRequests, toggleFileRequest } from '$lib/server/cloudDropbox';

export const GET: RequestHandler = async (event) => {
  const who = await cloudUser(event);
  return who ? json({ requests: await listFileRequests(who.user) }) : no(SIGN_IN, 401);
};

export const POST: RequestHandler = async (event) => {
  const who = await cloudUser(event);
  if (!who) return no(SIGN_IN, 401);
  const body = await bodyOf(event);
  try {
    const request = await createFileRequest(who.user, {
      title: String(body.title ?? ''),
      description: text(body.description),
      shownName: text(body.shownName),
      folderHash: text(body.folderHash),
      password: text(body.password),
      deadline: text(body.deadline) || null
    });
    return json({ request }, { status: 201 });
  } catch (err) {
    return problem(err);
  }
};

export const PATCH: RequestHandler = async (event) => {
  const who = await cloudUser(event);
  if (!who) return no(SIGN_IN, 401);
  const body = await bodyOf(event);
  try {
    await toggleFileRequest(who.user, String(body.hash ?? ''), body.active === true);
    return json({ ok: true });
  } catch (err) {
    return problem(err);
  }
};

export const DELETE: RequestHandler = async (event) => {
  const who = await cloudUser(event);
  if (!who) return no(SIGN_IN, 401);
  await deleteFileRequest(who.user, event.url.searchParams.get('hash') ?? '');
  return json({ ok: true });
};
