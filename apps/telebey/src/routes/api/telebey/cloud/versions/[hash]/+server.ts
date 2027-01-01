import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, cloudUser, no, problem, SIGN_IN } from '$lib/server/cloudDoor';
import { deleteFileVersion, listFileVersions, restoreFileVersion, streamFileVersion } from '$lib/server/cloudDropbox';

export const GET: RequestHandler = async (event) => {
  const who = await cloudUser(event);
  if (!who) return no(SIGN_IN, 401);
  const versionId = event.url.searchParams.get('versionId');
  if (versionId) return (await streamFileVersion(who.user, event.params.hash, versionId)) ?? no('That version isn’t there any more.', 404);
  try {
    return json({ versions: await listFileVersions(who.user, event.params.hash) });
  } catch (err) {
    return problem(err, 404);
  }
};

export const POST: RequestHandler = async (event) => {
  const who = await cloudUser(event);
  if (!who) return no(SIGN_IN, 401);
  try {
    return json({ ok: true, ...(await restoreFileVersion(who.user, event.params.hash, String((await bodyOf(event)).versionId ?? ''))) });
  } catch (err) {
    return problem(err);
  }
};

export const DELETE: RequestHandler = async (event) => {
  const who = await cloudUser(event);
  if (!who) return no(SIGN_IN, 401);
  try {
    await deleteFileVersion(who.user, event.params.hash, event.url.searchParams.get('versionId') ?? '');
    return json({ ok: true });
  } catch (err) {
    return problem(err, 404);
  }
};
