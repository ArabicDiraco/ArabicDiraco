import { writable } from 'svelte/store';
import type { ContentType } from '@arabicdiraco/sdk';

/**
 * What visitors who are not logged in keep: stories and shows, stocks and coins, homes. It stays in their own browser
 * and is never sent to us, apart from the ids that are needed to show today's price of a coin or a home.
 */
export interface DeviceSave {
  kind: 'content' | 'stock' | 'crypto' | 'home';
  /** The id the website uses for it: of the story, the ticker, the coin or the home. */
  id: string;
  title: string;
  /** For stories and shows: what it is, where it opens and who made it. */
  type?: ContentType;
  href?: string;
  author?: string;
  at: string;
}

const KEY = 'arabicdiraco_saved';
const MOST = 200;

export const deviceSaves = writable<DeviceSave[]>([]);

/** False until the browser has looked what was kept. Before that an empty list means nothing. */
export const savesRead = writable(false);

const KINDS = ['content', 'stock', 'crypto', 'home'];

/** What was kept, without anything that isn't a save: other scripts and older versions can write there too. */
export function readSaves(text: string | null): DeviceSave[] {
  try {
    const list = JSON.parse(text ?? '[]');
    if (!Array.isArray(list)) return [];
    return list
      .filter((s) => s && KINDS.includes(s.kind) && typeof s.id === 'string' && s.id && typeof s.title === 'string')
      // Only addresses on this website.
      .map((s) => (typeof s.href === 'string' && /^\/(?!\/)/.test(s.href) ? s : { ...s, href: undefined }))
      .slice(0, MOST);
  } catch {
    return [];
  }
}

/** What is kept right now. A page's own `onMount` runs before the layout has filled `deviceSaves`. */
export const savedNow = () => {
  try {
    return readSaves(localStorage.getItem(KEY));
  } catch {
    return [];
  }
};

export const isKept = (list: DeviceSave[], kind: DeviceSave['kind'], id: string) => list.some((s) => s.kind === kind && s.id === id);

/** Saves it, or takes it away when it was saved. Newest first. Returns whether it is saved now. */
export function toggleSave(save: Omit<DeviceSave, 'at'>): boolean {
  const list = savedNow();
  const kept = isKept(list, save.kind, save.id);
  const next = kept ? list.filter((s) => s.kind !== save.kind || s.id !== save.id) : [{ ...save, at: new Date().toISOString() }, ...list].slice(0, MOST);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // This browser doesn't let websites keep anything: it lasts until the page is closed.
  }
  deviceSaves.set(next);
  return !kept;
}

/** Reads what was kept once the page runs, and follows other tabs. Returns how to stop. */
export function followSaves(): () => void {
  deviceSaves.set(savedNow());
  savesRead.set(true);
  const other = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) deviceSaves.set(savedNow());
  };
  window.addEventListener('storage', other);
  return () => window.removeEventListener('storage', other);
}
