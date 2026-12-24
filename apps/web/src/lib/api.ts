import type { ArabicDiracoClient } from '@arabicdiraco/sdk';

let address = '';
let client: Promise<ArabicDiracoClient> | null = null;

/** The layout sets the address when the website starts; it is empty when there is no API. */
export function setApiUrl(url: string): void {
  if (url === address) return;
  address = url;
  client = null;
}

export const getApiUrl = () => address;

/**
 * The API for the browser, fetched when somebody needs it: most visits don't.
 * Fails without an API, so a call that may fail anyway needs no check of its own.
 */
export async function getBrowserClient(): Promise<ArabicDiracoClient> {
  if (!address) throw new Error('This website has no API.');
  const baseUrl = address;
  client ??= import('@arabicdiraco/sdk').then((sdk) => new sdk.ArabicDiracoClient({ baseUrl }));
  // After a failed download the next call tries again.
  return client.catch((err) => {
    client = null;
    throw err;
  });
}
