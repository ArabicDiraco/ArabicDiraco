import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  apiSignInApp,
  exchangeAtApi,
  isFresh,
  openTokens,
  refreshOnce,
  sealTokens,
  toNote,
  type ApiTokens
} from '../../src/lib/server/apiSession';

const tokens: ApiTokens = { accessToken: 'access-1', refreshToken: 'refresh-1', expiresAtUtc: '2030-01-01T00:00:00Z' };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeAll(() => {
  process.env.SITE_TOKEN_KEY = 'unit-test-key-for-sealing-only';
  process.env.PUBLIC_ARABICDIRACO_API_URL = 'http://api.test';
});

describe('sealed API tokens', () => {
  it('opens what it sealed and nothing else', () => {
    const sealed = sealTokens(tokens);
    expect(sealed.startsWith('v1.')).toBe(true);
    expect(sealed).not.toContain('access-1');
    expect(openTokens(sealed)).toEqual(tokens);
    expect(sealTokens(tokens)).not.toBe(sealed); // a new IV every time

    const [v, iv, body] = sealed.split('.');
    const flipped = body.slice(0, -2) + (body.endsWith('A') ? 'B' : 'A') + body.slice(-1);
    expect(openTokens(`${v}.${iv}.${flipped}`)).toBeNull();
    expect(openTokens('v2.' + iv + '.' + body)).toBeNull();
    expect(openTokens('')).toBeNull();
    expect(openTokens(null)).toBeNull();
  });

  it('treats a token as fresh only with more than a minute left', () => {
    const now = Date.parse('2030-01-01T00:00:00Z');
    expect(isFresh({ ...tokens, expiresAtUtc: '2030-01-01T00:02:00Z' }, now)).toBe(true);
    expect(isFresh({ ...tokens, expiresAtUtc: '2030-01-01T00:00:30Z' }, now)).toBe(false);
    expect(isFresh({ ...tokens, expiresAtUtc: 'not a date' }, now)).toBe(false);
  });

  it('accepts only known notes and plain app keys', () => {
    expect(toNote('STAFF_ACCOUNT')).toBe('STAFF_ACCOUNT');
    expect(toNote('<script>')).toBeNull();
    process.env.API_SIGN_IN_APP = 'Web';
    expect(apiSignInApp()).toBe('web');
    process.env.API_SIGN_IN_APP = '../x';
    expect(apiSignInApp()).toBe('');
    delete process.env.API_SIGN_IN_APP;
  });
});

describe('talking to the API', () => {
  it('maps the exchange answers', async () => {
    const ok = vi.fn(async () => jsonResponse(200, { central: { id: 'c1', email: 'a@b.c' }, api: null, apiUnavailableReason: 'STAFF_ACCOUNT', scopes: '' }));
    const result = await exchangeAtApi('web', 'code', 'verifier', ok as unknown as typeof fetch);
    expect(result.kind).toBe('ok');
    expect(JSON.parse((ok.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ app: 'web', code: 'code', codeVerifier: 'verifier' });

    const answer = (status: number, code: string) => vi.fn(async () => jsonResponse(status, { error: { code, message: 'x' } })) as unknown as typeof fetch;
    expect((await exchangeAtApi('web', 'c', 'v', answer(400, 'INVALID_CODE'))).kind).toBe('expired');
    expect((await exchangeAtApi('web', 'c', 'v', answer(403, 'BLOCKED'))).kind).toBe('blocked');
    expect((await exchangeAtApi('web', 'c', 'v', answer(503, 'AUTH_UNAVAILABLE'))).kind).toBe('unavailable');
    expect((await exchangeAtApi('web', 'c', 'v', answer(503, 'NOT_CONFIGURED'))).kind).toBe('fallback');
    expect((await exchangeAtApi('web', 'c', 'v', answer(400, 'UNKNOWN_APP'))).kind).toBe('fallback');
    const down = vi.fn(async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;
    expect((await exchangeAtApi('web', 'c', 'v', down)).kind).toBe('fallback');
  });

  it('refreshes a token once even when several requests ask at the same time or just after', async () => {
    let calls = 0;
    const api = vi.fn(async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 20));
      return jsonResponse(200, { accessToken: `access-${calls + 1}`, refreshToken: `refresh-${calls + 1}`, expiresAtUtc: '2030-01-01T00:15:00Z' });
    }) as unknown as typeof fetch;

    const [a, b] = await Promise.all([refreshOnce('shared-old', api), refreshOnce('shared-old', api)]);
    const late = await refreshOnce('shared-old', api);
    expect(calls).toBe(1);
    expect(a).toEqual(b);
    expect(late).toEqual(a);
    expect(a.kind === 'ok' && a.tokens.accessToken).toBe('access-2');

    const rejected = vi.fn(async () => jsonResponse(400, { error: 'Invalid or expired refresh token.' })) as unknown as typeof fetch;
    expect((await refreshOnce('spent', rejected)).kind).toBe('rejected');
    const down = vi.fn(async () => jsonResponse(502, {})) as unknown as typeof fetch;
    expect((await refreshOnce('later', down)).kind).toBe('unreachable');
  });
});
