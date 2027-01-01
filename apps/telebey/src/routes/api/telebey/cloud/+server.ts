import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { no, SIGN_IN } from '$lib/server/cloudDoor';
import { listCloudWorkspace, type CloudSort, type CloudView } from '$lib/server/cloudStore';

const VIEWS: string[] = ['all', 'photos', 'recent', 'big', 'starred', 'shared', 'mine', 'trash'] satisfies CloudView[];
const SORTS: string[] = ['date_desc', 'name_asc', 'name_desc', 'size_desc', 'size_asc'] satisfies CloudSort[];

export const GET: RequestHandler = async ({ locals, url }) => {
  if (!locals.user) return no(SIGN_IN, 401);
  const asked = (name: string, known: string[]) => { const value = url.searchParams.get(name) ?? ''; return known.includes(value) ? value : known[0]; };
  return json(
    await listCloudWorkspace(locals.user, {
      view: asked('view', VIEWS) as CloudView,
      sort: asked('sort', SORTS) as CloudSort,
      folderHash: url.searchParams.get('folder') ?? '0',
      q: url.searchParams.get('q') ?? '',
      type: url.searchParams.get('type') ?? 'all',
      pages: Number(url.searchParams.get('pages') ?? 1),
      page: Number(url.searchParams.get('page') ?? 0)
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
};
