import { ArabicDiracoClient, type ArabicDiracoClientOptions } from '@arabicdiraco/sdk';
import { dev } from '$app/environment';

/**
 * The DIRACO API (`src/ArabicDiraco.Api`) has our own stories, podcasts and radio, the practice accounts, the menu and
 * the settings of the app. The website also runs without one. Then nothing asks for it, so no page waits for a server
 * that isn't there, and what only the API has is empty or comes from what the website has itself.
 */
const read = (name: string) => (process.env[name] || '').trim().replace(/\/+$/, '');

/** The address browsers use; empty without an API. While developing it is the API on this computer. */
export const browserApiUrl = () => read('PUBLIC_ARABICDIRACO_API_URL') || (dev ? 'http://localhost:5000' : '');

/** The address this server uses; empty without an API. */
export const apiUrl = () => read('INTERNAL_ARABICDIRACO_API_URL') || browserApiUrl();

export const apiConfigured = () => !!apiUrl();

/** What a client on this server needs. Without an API every call fails at once. */
export const apiOptions = (fetchImpl?: typeof fetch): ArabicDiracoClientOptions => ({
  baseUrl: apiUrl(),
  customFetch: apiConfigured() ? fetchImpl : () => Promise.reject(new Error('This website has no API.'))
});

export const apiClient = (fetchImpl?: typeof fetch) => new ArabicDiracoClient(apiOptions(fetchImpl));
