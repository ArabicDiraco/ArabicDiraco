import type { MobileAppDocument } from '@arabicdiraco/sdk';

/**
 * What administrators set for the iPhone app (admin: iPhone app). Kept for 30 seconds; when the API can't be reached
 * the last answer stays in use, and before any answer this is null and the app shows its built-in default.
 */
const TTL_MS = 30_000;
const TIMEOUT_MS = 1_500;

let last: { at: number; value: MobileAppDocument | null } | null = null;
let running: Promise<MobileAppDocument | null> | null = null;

function apiUrl(): string {
  return (process.env.INTERNAL_ARABICDIRACO_API_URL || process.env.PUBLIC_ARABICDIRACO_API_URL || 'http://localhost:5000').replace(/\/$/, '');
}

async function load(): Promise<MobileAppDocument | null> {
  try {
    const res = await fetch(`${apiUrl()}/api/v1/mobile-app/public`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!res.ok) throw new Error(`the API answered ${res.status}`);
    const body = (await res.json()) as MobileAppDocument;
    if (!Array.isArray(body?.tabs) || !body.features) throw new Error('the answer is not the app settings');
    return body;
  } catch (err) {
    console.error(`App settings could not be loaded: ${(err as Error).message}`);
    return last?.value ?? null;
  }
}

export function appConfig(): Promise<MobileAppDocument | null> {
  if (last && Date.now() - last.at < TTL_MS) return Promise.resolve(last.value);
  running ??= load()
    .then((value) => {
      last = { at: Date.now(), value };
      return value;
    })
    .finally(() => (running = null));
  return running;
}
