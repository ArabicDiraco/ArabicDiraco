import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, cloudKey, NO_KEY, no, problem } from '$lib/server/cloudDoor';
import { createCloudFolder, listCloudWorkspace } from '$lib/server/cloudStore';

export const GET: RequestHandler = async (event) => {
  const user = await cloudKey(event);
  if (!user) return no(NO_KEY, 401);
  const { folders, tree } = await listCloudWorkspace(user, { folderHash: event.url.searchParams.get('parent') ?? '0' });
  return json({ folders, tree });
};

export const POST: RequestHandler = async (event) => {
  const user = await cloudKey(event);
  if (!user) return no(NO_KEY, 401);
  const body = await bodyOf(event);
  try {
    return json({ folder: await createCloudFolder(user, String(body.name ?? ''), String(body.parentHash ?? '0')) }, { status: 201 });
  } catch (err) {
    return problem(err);
  }
};
