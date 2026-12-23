import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_GEO_CONFIG } from '@arabicdiraco/geo-guard';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));

const { closedCountries, keepPage } = await import('$lib/server/pageCache');

const KEPT = 'Netlify-CDN-Cache-Control';

async function answer(over: Partial<Parameters<typeof keepPage>[0]> = {}, init: ResponseInit = {}, body = 'x') {
  const response = over.response ?? new Response(body, { headers: { 'x-diraco-country': 'NL' }, ...init });
  await keepPage({ route: '/news', method: 'GET', signedIn: false, dataOnly: false, ...over, response }, DEFAULT_GEO_CONFIG);
  return response.headers;
}

describe('pages Netlify may keep', () => {
  it('keeps a public page for a visitor, without saying where that visitor was', async () => {
    const headers = await answer();
    expect(headers.get(KEPT)).toBe('public, durable, s-maxage=120, stale-while-revalidate=600');
    expect(headers.has('x-diraco-country')).toBe(false);
  });

  it('keeps nothing for someone who is logged in, or with a cookie on it', async () => {
    expect((await answer({ signedIn: true })).get(KEPT)).toBe('no-store');
    expect((await answer({}, { headers: { 'set-cookie': 'a=b' } })).get(KEPT)).toBe('no-store');
  });

  it.each(['/messages', '/saved', '/settings', '/support', '/auth', '/invest/account', '/api/health', 'toString', null])(
    'does not keep %s',
    async (route) => {
      expect((await answer({ route })).has(KEPT)).toBe(false);
    }
  );

  it('does not keep errors, sent forms, or what a page forbids', async () => {
    expect((await answer({}, { status: 404 })).has(KEPT)).toBe(false);
    expect((await answer({}, { status: 503 })).has(KEPT)).toBe(false);
    expect((await answer({ method: 'POST' })).has(KEPT)).toBe(false);
    expect((await answer({}, { headers: { 'cache-control': 'private, no-store' } })).has(KEPT)).toBe(false);
  });

  it('keeps the data of a page only when no part of it is an error', async () => {
    const data = (nodes: unknown[]) =>
      answer(
        { dataOnly: true },
        { headers: { 'cache-control': 'private, no-store', 'content-type': 'application/json' } },
        JSON.stringify({ type: 'data', nodes })
      );
    expect((await data([{ type: 'skip' }, { type: 'data' }, null])).get(KEPT)).toContain('s-maxage=120');
    expect((await data([{ type: 'data' }, { type: 'error', status: 500 }])).has(KEPT)).toBe(false);
  });

  it('tells apart who may see a page, on every answer', async () => {
    const vary = (await answer({ route: '/messages', signedIn: true })).get('Netlify-Vary')!;
    expect(vary).toBe((await answer()).get('Netlify-Vary'));
    expect(vary).toMatch(/^query,cookie=diraco_session\|diraco_authentic_session,country=[A-Z+]+$/);
    const closed = closedCountries(DEFAULT_GEO_CONFIG);
    expect(closed).toContain('IR');
    expect(closed).toContain('SA');
    expect(closed).not.toContain('AE');
    expect(vary.split('country=')[1].split('+')).toEqual(closed);
  });
});
