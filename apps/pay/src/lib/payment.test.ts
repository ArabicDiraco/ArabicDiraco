import { describe, expect, it } from 'vitest';
import { emptyInput, parseAmount, validate } from './payment';

const good = { ...emptyInput(), amount: '1250.50', reference: 'INV-2026-0142', payerName: 'Acme LLC', payerEmail: 'pay@example.com' };

describe('parseAmount', () => {
  it('reads dot and comma decimals', () => {
    expect(parseAmount('1250.50')).toBe(1250.5);
    expect(parseAmount('1,250.50')).toBe(1250.5);
    expect(parseAmount('1.250,50')).toBe(1250.5);
    expect(parseAmount('250')).toBe(250);
  });

  it('rejects other input', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('-5')).toBeNull();
    expect(parseAmount('1.234')).toBeNull();
  });
});

describe('validate', () => {
  it('accepts complete details', () => {
    const { details, errors } = validate(good);
    expect(errors).toEqual({});
    expect(details).toMatchObject({ amount: 1250.5, currency: 'EUR', reference: 'INV-2026-0142' });
  });

  it('names each missing or wrong field', () => {
    const { details, errors } = validate({ ...emptyInput(), currency: 'GBP', payerEmail: 'nope' });
    expect(details).toBeNull();
    expect(Object.keys(errors).sort()).toEqual(['amount', 'currency', 'payerEmail', 'payerName', 'reference']);
  });

  it('keeps amounts within limits', () => {
    expect(validate({ ...good, amount: '0.50' }).errors.amount).toBeDefined();
    expect(validate({ ...good, amount: '2000000' }).errors.amount).toBeDefined();
  });

  it('allows only safe reference characters', () => {
    expect(validate({ ...good, reference: '<script>' }).errors.reference).toBeDefined();
  });
});
