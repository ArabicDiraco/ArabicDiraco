import { describe, expect, it } from 'vitest';
import { accountNumber, groupDigits, isNegative, isZero, money, tone, validAmount } from './format';

describe('money formatting', () => {
  it('groups digits as text, never through floating point', () => {
    expect(groupDigits('1234567.50')).toBe('1,234,567.50');
    expect(groupDigits('9007199254740993.01')).toBe('9,007,199,254,740,993.01');
    expect(groupDigits('100')).toBe('100');
    expect(groupDigits('-1000.5')).toBe('-1,000.5');
    expect(groupDigits('abc')).toBe('abc');
  });

  it('shows a true minus sign and the currency', () => {
    expect(money('-1250.50', 'AED')).toBe('−1,250.50 AED');
    expect(money('1250.50', 'EUR', { signed: true })).toBe('+1,250.50 EUR');
    expect(money('0.00', 'USD', { signed: true })).toBe('0.00 USD');
    expect(money(null, 'GBP')).toBe('—');
  });

  it('knows zero and negative', () => {
    expect(isZero('0.00')).toBe(true);
    expect(isZero('-0.00')).toBe(true);
    expect(isZero('0.01')).toBe(false);
    expect(isNegative('-0.00')).toBe(false);
    expect(isNegative('-3')).toBe(true);
  });
});

describe('amount input', () => {
  it('accepts plain decimals within the currency places', () => {
    expect(validAmount('100')).toBe(true);
    expect(validAmount('100.5')).toBe(true);
    expect(validAmount('100.55')).toBe(true);
  });

  it('refuses zero, negatives, too many places, exponents and separators', () => {
    for (const bad of ['0', '0.00', '-5', '1.234', '1e5', '1,000', '', ' ', 'NaN', '0x10']) expect(validAmount(bad)).toBe(false);
  });
});

describe('labels', () => {
  it('spaces account numbers for reading', () => {
    expect(accountNumber('ADC1234567890123')).toBe('ADC 1234 5678 9012 3');
    expect(accountNumber('SYS-FEES-AED')).toBe('SYS-FEES-AED');
  });

  it('gives a tone for statuses', () => {
    expect(tone('completed')).toBe('ok');
    expect(tone('pending_approval')).toBe('warn');
    expect(tone('rejected')).toBe('bad');
    expect(tone('something')).toBe('neutral');
  });
});
