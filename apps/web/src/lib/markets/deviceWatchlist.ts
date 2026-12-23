import { derived } from 'svelte/store';
import { deviceSaves, savesRead, type DeviceSave } from '$lib/stores/deviceSaves';
import { assetHref, type AssetKind, type AssetRow } from './types';

/** The stocks and coins a visitor follows in this browser, with the prices the website has for them now. */
export interface DeviceWatchlist {
  /** `loading` until the browser has looked, `failed` when there are no prices: the rows then have names only. */
  state: 'loading' | 'ready' | 'failed';
  rows: AssetRow[];
}

const FRESH_MS = 60_000;
const known = new Map<string, { at: number; row: AssetRow }>();
const keyOf = (kind: string, id: string) => `${kind}:${id}`;

const named = (s: DeviceSave): AssetRow => ({
  kind: s.kind as AssetKind,
  id: s.id,
  ticker: s.kind === 'stock' ? s.id : s.title,
  name: s.title,
  image: null,
  price: null,
  changePercent: null,
  href: assetHref(s.kind as AssetKind, s.id),
  watched: true
});

export const deviceWatchlist = derived<[typeof deviceSaves, typeof savesRead], DeviceWatchlist>(
  [deviceSaves, savesRead],
  ([$saves, $read], set) => {
    if (!$read) return;
    const mine = $saves.filter((s) => s.kind === 'stock' || s.kind === 'crypto');
    const rows = () => mine.map((s) => known.get(keyOf(s.kind, s.id))?.row ?? named(s));
    const old = mine.filter((s) => Date.now() - (known.get(keyOf(s.kind, s.id))?.at ?? 0) > FRESH_MS);
    if (!old.length) {
      set({ state: 'ready', rows: rows() });
      return;
    }
    const stop = new AbortController();
    const items = mine.map((s) => keyOf(s.kind, s.id)).sort();
    fetch(`/api/markets/watchlist?items=${encodeURIComponent(items.join(','))}`, { signal: stop.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { rows: AssetRow[] };
        for (const row of body.rows) known.set(keyOf(row.kind, row.id), { at: Date.now(), row });
        set({ state: 'ready', rows: rows() });
      })
      .catch(() => {
        if (!stop.signal.aborted) set({ state: 'failed', rows: rows() });
      });
    return () => stop.abort();
  },
  { state: 'loading', rows: [] }
);
