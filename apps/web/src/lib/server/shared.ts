import { getStore } from '@netlify/blobs';

/**
 * Storage every copy of this server can reach: Netlify's own ("Blobs"). Netlify starts and stops copies all the time
 * and none of them keeps files, so what one looked up (a news story, a list of prices) is put here for the next.
 *
 * It is a help and never a need: outside Netlify, or when it doesn't answer in time, reads are null and writes do
 * nothing.
 */
const TIMEOUT_MS = 2_500;

/** One try, with a time limit. The library itself would wait 5 seconds and try again up to five times. */
const once: typeof fetch = async (input, init) => {
  try {
    const res = await fetch(input, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.status === 429 || res.status >= 500 ? new Response(null, { status: 404 }) : res;
  } catch {
    return new Response(null, { status: 404 });
  }
};

function store(name: string) {
  const here = globalThis as { netlifyBlobsContext?: string };
  if (!here.netlifyBlobsContext && !process.env.NETLIFY_BLOBS_CONTEXT) return null;
  try {
    return getStore({ name, fetch: once });
  } catch {
    return null;
  }
}

export function sharedAvailable(): boolean {
  return store('probe') !== null;
}

export async function readShared<T>(name: string, key: string): Promise<T | null> {
  try {
    return ((await store(name)?.get(key, { type: 'json' })) as T | undefined) ?? null;
  } catch {
    return null;
  }
}

/** True when it was really kept. */
export async function writeShared(name: string, key: string, value: unknown): Promise<boolean> {
  const target = store(name);
  if (!target) return false;
  try {
    await target.setJSON(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Lets work finish after the answer has gone out; Netlify otherwise stops a copy as soon as it has answered. */
export function afterResponse(work: Promise<unknown>): void {
  const quiet = work.catch(() => undefined);
  try {
    (globalThis as { Netlify?: { context?: { waitUntil?: (p: Promise<unknown>) => void } } }).Netlify?.context?.waitUntil?.(quiet);
  } catch {
    // Not on Netlify: the server keeps running by itself.
  }
}
