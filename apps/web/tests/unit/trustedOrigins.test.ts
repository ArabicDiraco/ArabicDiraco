import { describe, expect, it } from 'vitest';
import { isTrustedOrigin } from '$lib/server/trustedOrigins';

const live = { NODE_ENV: 'production' };

describe('who may use /api/homenet for someone who is logged in', () => {
  it('trusts only the addresses that were set', () => {
    const vars = { ...live, PUBLIC_SITE_URL: 'https://diraco.example/', PUBLIC_HOMENET_URL: 'https://homes.example' };
    expect(isTrustedOrigin('https://diraco.example', vars)).toBe(true);
    expect(isTrustedOrigin('https://homes.example', vars)).toBe(true);
    expect(isTrustedOrigin('https://diraco.com', vars)).toBe(false);
    expect(isTrustedOrigin('https://homes.example.evil.example', vars)).toBe(false);
    expect(isTrustedOrigin('http://homes.example', vars)).toBe(false);
  });

  it('trusts nobody when nothing is set, and a developer’s own computer only while developing', () => {
    expect(isTrustedOrigin('https://diraco.com', live)).toBe(false);
    expect(isTrustedOrigin('http://localhost:3003', live)).toBe(false);
    expect(isTrustedOrigin('http://localhost:3003', {})).toBe(true);
    expect(isTrustedOrigin(null, {})).toBe(false);
    expect(isTrustedOrigin('null', {})).toBe(false);
  });
});
