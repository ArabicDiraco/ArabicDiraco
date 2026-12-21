import { describe, expect, it } from 'vitest';
import { decodeFlow, encodeFlow, safeRedirectPath, statesMatch, toPayUser } from './authFlow';

describe('safeRedirectPath', () => {
  it('keeps same-site paths', () => {
    expect(safeRedirectPath('/pay')).toBe('/pay');
    expect(safeRedirectPath('/payments/DP-1?new=1')).toBe('/payments/DP-1?new=1');
  });

  it('refuses other sites and the sign-in pages themselves', () => {
    for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', '/login', '/auth/callback', '', null]) {
      expect(safeRedirectPath(bad)).toBe('/');
    }
  });
});

describe('sign-in round trip', () => {
  it('carries state and verifier, and checks the state', () => {
    const flow = decodeFlow(encodeFlow({ state: 'abc', codeVerifier: 'v', redirectTo: '//evil.com' }));
    expect(flow).toEqual({ state: 'abc', codeVerifier: 'v', redirectTo: '/' });
    expect(statesMatch('abc', 'abc')).toBe(true);
    expect(statesMatch('abc', 'abd')).toBe(false);
    expect(decodeFlow('not-json')).toBeNull();
  });
});

describe('toPayUser', () => {
  it('uses the name, or falls back to the email name', () => {
    expect(toPayUser({ id: '1', email: 'sara@example.com', name: 'Sara' }).displayName).toBe('Sara');
    expect(toPayUser({ id: '1', email: 'sara@example.com' })).toEqual({ id: '1', email: 'sara@example.com', displayName: 'sara', avatarUrl: null });
  });
});
