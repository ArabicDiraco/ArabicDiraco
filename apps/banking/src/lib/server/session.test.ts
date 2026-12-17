import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));

const { safeNext } = await import('./session');
const { toError, tokenExpiresAt } = await import('./api');

describe('session helpers', () => {
  it('only follows same-site paths after sign-in', () => {
    expect(safeNext('/c/BC-1/pay')).toBe('/c/BC-1/pay');
    for (const bad of [null, '', 'https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)']) expect(safeNext(bad)).toBe('/');
  });

  it('reads a JWT expiry without trusting it', () => {
    const payload = Buffer.from(JSON.stringify({ exp: 2000000000 })).toString('base64url');
    expect(tokenExpiresAt(`h.${payload}.s`)).toBe(2000000000 * 1000);
    expect(tokenExpiresAt('nonsense')).toBeNull();
  });

  it('turns platform errors into messages', () => {
    const e = toError(400, JSON.stringify({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Check the payment.', details: { amount: 'Too much.' } } }));
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(e.message).toBe('Check the payment.');
    expect(toError(401, 'nope').code).toBe('UNAUTHENTICATED');
    expect(toError(400, JSON.stringify({ error: 'Bad token' })).message).toBe('Bad token');
  });
});
