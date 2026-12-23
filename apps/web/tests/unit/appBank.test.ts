import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import type { UserProfile } from '@arabicdiraco/sdk';
import { appBank } from '$lib/server/appBank';
import { chooseCustomer, moneyText, type BankMembership } from '$lib/server/bank';

const person = (id: string) => ({ id, email: 'x@example.com', displayName: 'Sami' }) as unknown as UserProfile;
const member = (reference: string, type: string, status = 'active'): BankMembership => ({ reference, type, status, displayName: reference, role: 'owner' });
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const session = () => answer({ accessToken: 'read-token', expiresAtUtc: new Date(Date.now() + 9e5).toISOString() });

describe('the bank in the app', () => {
  beforeEach(() => {
    vi.stubEnv('DIRACO_PAY_API_URL', 'http://bank');
    vi.stubEnv('DIRACO_PAY_API_KEY', 'secret-key');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('writes amounts without rounding them', () => {
    expect(moneyText('-1250.50', 'AED')).toBe('−1,250.50 AED');
    expect(moneyText('9007199254740993.10', 'EUR')).toBe('9,007,199,254,740,993.10 EUR');
    expect(moneyText('0.12340000', 'BTC')).toBe('0.1234 BTC');
    expect(moneyText('2.00000000', 'ETH')).toBe('2.00 ETH');
  });

  it('opens the chosen customer, never one the person does not have', () => {
    const list = [member('B', 'business'), member('P', 'personal'), member('X', 'business', 'closed')];
    expect(chooseCustomer(list, 'B')?.reference).toBe('B');
    expect(chooseCustomer(list, 'Z')?.reference).toBe('P');
    expect(chooseCustomer(list, 'X')?.reference).toBe('P');
    expect(chooseCustomer([], null)).toBeNull();
  });

  it('says when no bank is connected', async () => {
    vi.stubEnv('DIRACO_PAY_API_KEY', '');
    expect((await appBank(person('a'), null)).state).toBe('off');
  });

  it('asks for a token that can only read, with the id Diraco Pay knows', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return url.endsWith('/session') ? session() : answer([]);
    });
    expect((await appBank(person('authentic:abc'), null)).state).toBe('none');
    expect(JSON.parse(calls[0].init.body as string)).toMatchObject({ centralUserId: 'abc', access: 'read' });
    expect(JSON.stringify(calls[1].init.headers)).not.toContain('secret-key');
  });

  it('asks for a new token once when the old one is refused, and reports a silent bank as an error', async () => {
    let refused = 0;
    vi.stubGlobal('fetch', async (url: string) => (url.endsWith('/session') ? session() : refused++ ? answer([]) : answer({}, 401)));
    expect((await appBank(person('retry'), null)).state).toBe('none');
    vi.stubGlobal('fetch', async () => { throw new Error('offline'); });
    await expect(appBank(person('silent'), null)).rejects.toMatchObject({ status: 503 });
  });
});
