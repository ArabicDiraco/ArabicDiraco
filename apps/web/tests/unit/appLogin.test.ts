import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import type { UserProfile } from '@arabicdiraco/sdk';
import { createAppCode, readAppToken, redeemAppCode } from '$lib/server/appLogin';
import { seal } from '$lib/server/sealed';

const user = { id: 'u1', email: 'a@b.c', username: 'sami', displayName: 'Sami', role: 'Admin' } as unknown as UserProfile;
const verifier = 'v'.repeat(43);
const challenge = createHash('sha256').update(verifier).digest('base64url');

describe('app login', () => {
  beforeEach(() => vi.stubEnv('SESSION_SECRET', 'x'.repeat(40)));
  afterEach(() => vi.unstubAllEnvs());

  it('trades a code for a token that names the person, never as an administrator', () => {
    const session = redeemAppCode(createAppCode(user, challenge), verifier)!;
    expect(readAppToken(`Bearer ${session.token}`)).toMatchObject({ id: 'u1', displayName: 'Sami', role: 'User' });
  });

  it('refuses a code caught by another app, an old code and a changed one', () => {
    const code = createAppCode(user, challenge);
    expect(redeemAppCode(code, 'w'.repeat(43))).toBeNull();
    expect(redeemAppCode(code, undefined)).toBeNull();
    expect(redeemAppCode(code, verifier, Date.now() + 3 * 60_000)).toBeNull();
    expect(redeemAppCode(`${code.slice(0, -2)}AA`, verifier)).toBeNull();
  });

  it('accepts only app tokens: no codes, website cookies or old tokens', () => {
    const { token } = redeemAppCode(createAppCode(user, challenge), verifier)!;
    expect(readAppToken(`Bearer ${createAppCode(user, challenge)}`)).toBeNull();
    expect(readAppToken(`Bearer ${seal({ provider: 'authentic', authentic: { subject: 's' } })}`)).toBeNull();
    expect(readAppToken(`Bearer ${token}`, Date.now() + 31 * 86_400_000)).toBeNull();
    expect(readAppToken(null)).toBeNull();
    vi.stubEnv('SESSION_SECRET', 'y'.repeat(40));
    expect(readAppToken(`Bearer ${token}`)).toBeNull();
  });
});
