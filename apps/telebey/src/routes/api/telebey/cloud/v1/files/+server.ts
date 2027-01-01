import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { cloudKey, NO_KEY, no } from '$lib/server/cloudDoor';
import { listCloudWorkspace } from '$lib/server/cloudStore';

export const GET: RequestHandler = async (event) => {
  const user = await cloudKey(event);
  if (!user) return no(NO_KEY, 401);
  const q = event.url.searchParams;
  const { files, more, page, space } = await listCloudWorkspace(user, { folderHash: q.get('folder') ?? '0', q: q.get('q') ?? '', page: Number(q.get('page') ?? 0) });
  return json({ files, more, page, space });
};
