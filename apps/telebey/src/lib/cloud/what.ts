import { derived } from 'svelte/store';
import type { CloudFile, CloudFolder } from '$lib/server/cloudFiles';
import type { CloudFolderNode } from '$lib/server/cloudStore';
import { date, t } from '$lib/i18n';
import { ago } from '$lib/usage';
import { size } from './size';

/** Small things that every part of the Cloud pages needs. */

export type Item = CloudFile | CloudFolder;
export const isFile = (item: Item): item is CloudFile => 'mime' in item;
export const typeOf = (item: Item): 'file' | 'folder' => (isFile(item) ? 'file' : 'folder');

/** "3 hours ago" for the last day, and the date for everything before. */
export const when = derived([ago, date], ([$ago, $date]) => (iso: string) => (Date.now() - Date.parse(iso) < 86_400_000 ? $ago(iso) : $date(iso)));

/** The grey line under a name. */
export const about = derived([t, when], ([$t, $when]) => (item: Item) =>
  isFile(item) ? `${size(item.sizeBytes)} · ${$when(item.updatedAt)}` : item.itemCount ? $t('{n} items', { n: item.itemCount }) : $t('Empty')
);

export const fileUrl = (hash: string, { link = '', save = false } = {}): string => {
  const q = [save && 'download=1', link && `link=${link}`].filter(Boolean).join('&');
  return `/api/telebey/cloud/file/${hash}${q ? `?${q}` : ''}`;
};

/** What kind of file it is, by its name, before the server has said so. */
export function guess(name: string): { ext: string; fileType: string } {
  const ext = /\.(\w+)$/.exec(name)?.[1].toLowerCase() ?? '';
  const fileType = /^(jpe?g|png|gif|webp|avif|hei[cf]|bmp|tiff?|dng)$/.test(ext) ? 'image' : /^(mp4|mov|m4v|webm|3gp|mkv|avi)$/.test(ext) ? 'video' : /^(mp3|m4a|aac|wav|ogg|opus|flac|amr)$/.test(ext) ? 'audio' : 'other';
  return { ext, fileType };
}

/** More doesn't fit in an address. */
export const MOST_IN_ZIP = 300;
export function zipUrl(items: { hash: string; folder: boolean }[], link = ''): string {
  const q = items.map((i) => `${i.folder ? 'folder' : 'file'}=${i.hash}`);
  return `/api/telebey/cloud/zip?${[...q, ...(link ? [`link=${link}`] : [])].join('&')}`;
}

/** Downloads without leaving the page. The server says that it has to be saved. */
export function save(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.click();
}

/** Every folder under the one it is in, with how deep it is. */
export function inOrder(tree: CloudFolderNode[], parent = '0', depth = 0): (CloudFolderNode & { depth: number })[] {
  return tree.filter((f) => f.parentHash === parent).flatMap((f) => [{ ...f, depth }, ...(depth < 40 ? inOrder(tree, f.hash, depth + 1) : [])]);
}
