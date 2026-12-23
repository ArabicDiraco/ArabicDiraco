import { ArabicDiracoClient } from '@arabicdiraco/sdk';

let address = '';
let client: ArabicDiracoClient | null = null;

/** The layout sets the address when the website starts; it is empty when there is no API. */
export function setApiUrl(url: string): void {
  if (url === address) return;
  address = url;
  client = null;
}

export const getApiUrl = () => address;

/** The API for the browser. Throws without one, so a call that may fail anyway needs no check of its own. */
export function getBrowserClient(): ArabicDiracoClient {
  if (!address) throw new Error('This website has no API.');
  return (client ??= new ArabicDiracoClient({ baseUrl: address }));
}
