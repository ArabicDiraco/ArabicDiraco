import { createHash } from 'node:crypto';
import { afterResponse, readShared, writeShared } from '../shared';

/**
 * Small in-memory cache for market data. The providers' free plans allow only a few
 * requests per minute, so every answer is kept for a while, concurrent requests for the
 * same key share one fetch, and when a refresh fails the last good answer is served.
 */

export class MarketError extends Error {
  constructor(
    message = 'Market data is not available right now.',
    public readonly status = 503
  ) {
    super(message);
  }
}

interface Entry {
  value: unknown;
  freshUntil: number;
  keepUntil: number;
}

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const MAX_ENTRIES = 500;

/** `load` says when its value was fetched, because it may have been kept elsewhere for a while already. */
async function remember<T>(key: string, ttlMs: number, staleMs: number, load: () => Promise<{ at: number; value: T }>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.freshUntil > now) return hit.value as T;

  const running = inflight.get(key);
  if (running) return running as Promise<T>;

  const task = (async () => {
    try {
      const { at, value } = await load();
      if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value as string);
      store.set(key, { value, freshUntil: at + ttlMs, keepUntil: at + ttlMs + staleMs });
      return value;
    } catch (err) {
      // provider down or rate limited: fall back to the last good answer
      if (hit && hit.keepUntil > Date.now()) return hit.value as T;
      throw err;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, task);
  return task;
}

export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>, staleMs = 12 * 3_600_000): Promise<T> {
  return remember(key, ttlMs, staleMs, async () => ({ value: await load(), at: Date.now() }));
}

const sharedKey = (key: string) =>
  `${key.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}-${createHash('sha256').update(key).digest('hex').slice(0, 12)}`;

/**
 * `cached`, and every copy of this server uses the same answer. On Netlify a new copy starts with an empty memory, and
 * the providers count all copies together. Only for values that are the same after being turned into JSON.
 */
export function cachedForAll<T>(key: string, ttlMs: number, load: () => Promise<T>, staleMs = 12 * 3_600_000): Promise<T> {
  return remember(key, ttlMs, staleMs, async () => {
    const kept = await readShared<{ at: number; value: T }>('cache', sharedKey(key));
    if (kept && Date.now() - kept.at < ttlMs) return kept;
    try {
      const fresh = { value: await load(), at: Date.now() };
      afterResponse(writeShared('cache', sharedKey(key), fresh));
      return fresh;
    } catch (err) {
      // An old answer counts as fresh for a minute, so a provider in trouble isn't asked on every visit.
      if (kept && Date.now() - kept.at < ttlMs + staleMs) return { value: kept.value, at: Date.now() - ttlMs + 60_000 };
      throw err;
    }
  });
}

/** For tests. */
export function clearMarketCache() {
  store.clear();
  inflight.clear();
}

/** What a provider answers when it is only busy; a moment later it often works. */
const BUSY = new Set([429, 502, 503, 504]);
const WAIT_MS = 1_200;

export async function getJson(url: string, headers: Record<string, string> = {}): Promise<any> {
  for (let again = false; ; again = true) {
    let res: Response | null = null;
    try {
      res = await fetch(url, { headers: { accept: 'application/json', ...headers }, signal: AbortSignal.timeout(12_000) });
      if (res.ok) return await res.json();
    } catch (err) {
      // A provider that takes too long is not asked twice: the visitor is waiting.
      if ((err as Error).name === 'TimeoutError') again = true;
    }
    if (res?.status === 404) throw new MarketError('Not found.', 404);
    if (again || (res && !BUSY.has(res.status))) {
      // Only the name of the provider: an address can have a key in it.
      console.warn(`[markets] No answer from ${new URL(url).host} (${res?.status ?? 'no connection'})`);
      throw new MarketError();
    }
    await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
  }
}
