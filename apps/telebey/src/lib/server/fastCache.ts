/**
 * Keeps answers in memory for a moment: lists that everybody reads, and what comes from the CMS.
 *
 * Whoever changes something calls `invalidateCache` right after it, and then nobody sees the old one any more. That goes for one server
 * process, which is all this site has. What comes out of here is shared, so change a copy.
 */

interface Entry {
  value: unknown;
  freshUntil: number;
  staleUntil: number;
}

/** Part of a key can come from a visitor, so there has to be an end to it. */
const MOST = 500;
const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
/** Goes up with every change. What somebody began to read before that is old by the time it arrives, so it isn't kept. */
let changes = 0;

function read<T>(key: string, ttlMs: number, staleMs: number, loader: () => Promise<T>): Promise<T> {
  const before = changes;
  const job: Promise<T> = loader()
    .then((value) => {
      if (changes === before) {
        store.delete(key);
        if (store.size >= MOST) store.delete(store.keys().next().value!);
        const now = Date.now();
        store.set(key, { value, freshUntil: now + ttlMs, staleUntil: now + ttlMs + staleMs });
      }
      return value;
    })
    .finally(() => {
      if (inflight.get(key) === job) inflight.delete(key);
    });
  inflight.set(key, job);
  return job;
}

/** With `staleMs`, an old answer goes out right away while a new one is fetched. */
export async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>, staleMs = 0): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && now < hit.freshUntil) return hit.value as T;
  const busy = inflight.get(key) as Promise<T> | undefined;
  if (hit && now < hit.staleUntil) {
    if (!busy) read(key, ttlMs, staleMs, loader).catch(() => undefined);
    return hit.value as T;
  }
  return busy ?? read(key, ttlMs, staleMs, loader);
}

/** Forgets every answer whose key begins with this. */
export function invalidateCache(prefix: string): void {
  changes++;
  for (const map of [store, inflight]) for (const key of map.keys()) if (key.startsWith(prefix)) map.delete(key);
}
