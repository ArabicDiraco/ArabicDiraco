import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A website that is online without the DIRACO API: nothing asks for it, and what it gives by itself stays there. */
vi.mock('$app/environment', () => ({ dev: false, browser: false, building: false }));
vi.mock('$env/dynamic/private', () => ({ env: process.env }));

const NAMES = ['PUBLIC_ARABICDIRACO_API_URL', 'INTERNAL_ARABICDIRACO_API_URL', 'AUTHENTIC_CLIENT_ID', 'AUTHENTIC_CLIENT_SECRET', 'AUTH_ISSUER', 'SESSION_SECRET'];
const before = new Map(NAMES.map((n) => [n, process.env[n]]));

beforeEach(() => {
  vi.resetModules();
  for (const n of NAMES) delete process.env[n];
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const [n, value] of before) value === undefined ? delete process.env[n] : (process.env[n] = value);
});

const settings = async () => {
  const { GET } = await import('../../src/routes/api/app/config/+server');
  const res = (await GET({} as never)) as Response;
  return { status: res.status, body: await res.json() };
};

describe('without an API', () => {
  it('has no address for browsers to look for, and every call fails at once', async () => {
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    const { apiClient, apiConfigured, browserApiUrl } = await import('$lib/server/api');
    expect(browserApiUrl()).toBe('');
    expect(apiConfigured()).toBe(false);
    await expect(apiClient(fetched as never).brokerage.instruments()).rejects.toThrow();
    const { siteNavigation } = await import('$lib/server/navigation');
    expect(await siteNavigation()).toBeNull();
    expect(fetched).not.toHaveBeenCalled();
  });

  it('gives the app its standard settings, without a login that nobody can use', async () => {
    const { status, body } = await settings();
    expect(status).toBe(200);
    expect(body.tabs.length).toBeGreaterThan(2);
    expect(body.features.login).toBe(false);
  });

  it('has its own practice market', async () => {
    const { practiceAccess, practiceInstrument, practiceInstruments } = await import('$lib/server/invest/practice');
    expect(await practiceInstruments({} as never)).toHaveLength(24);
    expect((await practiceInstrument({} as never, 'AAPL')).instrument.name).toBe('Apple Inc.');
    await expect(practiceInstrument({} as never, 'NOPE')).rejects.toMatchObject({ status: 404 });
    expect(await practiceAccess({ user: null } as never)).toEqual({ access: { state: 'device' }, portfolio: null });
  });
});

describe('with an API that does not answer', () => {
  it('says so, and does not make up prices or settings', async () => {
    process.env.PUBLIC_ARABICDIRACO_API_URL = 'https://api.example.com/';
    vi.stubGlobal('fetch', () => Promise.reject(new Error('down')));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { apiClient, browserApiUrl } = await import('$lib/server/api');
    expect(browserApiUrl()).toBe('https://api.example.com');
    const { practiceInstruments } = await import('$lib/server/invest/practice');
    await expect(practiceInstruments(apiClient(fetch))).rejects.toMatchObject({ status: 503 });
    expect((await settings()).status).toBe(503);
  });
});
