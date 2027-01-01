import { renderSVG } from 'uqr';
import type { PageServerLoad } from './$types';
import { listCloudDatasets, listCloudModels } from '$lib/server/cloudCatalog';
import { limits, listCloudActivity, listFileRequests } from '$lib/server/cloudDropbox';
import { cloudFrame, getCloudSettings, listCloudNotifications, listCloudWorkspace, type CloudFile, type CloudFolder, type CloudSort, type CloudView } from '$lib/server/cloudStore';

const LISTS: string[] = ['all', 'photos', 'recent', 'big', 'starred', 'shared', 'mine', 'trash'] satisfies CloudView[];
const VIEWS = [...LISTS, 'asks', 'activity', 'models', 'datasets'];
const SORTS: string[] = ['date_desc', 'name_asc', 'name_desc', 'size_desc', 'size_asc'] satisfies CloudSort[];
const TYPES = ['', 'image', 'media', 'document', 'archive'];

/** For lists that aren't files. */
const NOTHING = { folderHash: '0', breadcrumbs: [], inside: null, here: null, folders: [] as CloudFolder[], files: [] as CloudFile[], more: false, pages: 1, page: 0 };

export const load: PageServerLoad = async ({ locals, url, cookies, depends }) => {
  const user = locals.user;
  if (!user) {
    const { quotaBytes, doors } = await getCloudSettings();
    // Somebody who looks at this on a computer can open it on their phone with the code.
    return { cloud: null, start: { quotaBytes, doors, qr: renderSVG(`${url.origin}/cloud`, { border: 1, ecc: 'M' }) } };
  }
  depends('cloud:files');

  const asked = (name: string, known: string[]) => { const value = url.searchParams.get(name) ?? ''; return known.includes(value) ? value : known[0]; };
  const view = asked('view', VIEWS);
  const type = asked('type', TYPES);
  const sort = asked('sort', SORTS) as CloudSort;
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
  const isList = LISTS.includes(view);

  const [list, notes, requests, activity, models, datasets, { doors }, { maxFileBytes, accept }] = await Promise.all([
    isList
      ? listCloudWorkspace(user, { view: view as CloudView, folderHash: url.searchParams.get('folder') ?? '0', q, type, sort, pages: Number(url.searchParams.get('pages') ?? 1) })
      : cloudFrame(user).then((frame) => ({ ...NOTHING, ...frame })),
    listCloudNotifications(user),
    view === 'asks' ? listFileRequests(user) : [],
    view === 'activity' ? listCloudActivity(user.id) : [],
    view === 'models' ? listCloudModels() : [],
    view === 'datasets' ? listCloudDatasets() : [],
    getCloudSettings(),
    limits()
  ]);

  return { start: null, cloud: { ...list, view, type, sort, q, requests, activity, models, datasets, notes: notes.notifications, unread: notes.unreadCount, doors, maxFileBytes, accept, look: cookies.get('tb_cloud_look') === 'grid' ? 'grid' : 'list' } };
};
