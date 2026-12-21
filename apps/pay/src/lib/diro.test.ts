import { describe, expect, it } from 'vitest';
import { diroIsPaid, diroMoney, refundable, statusLabel, toMinor } from './diro';

describe('diro helpers', () => {
  it('parses amounts to cents', () => {
    expect(toMinor('25')).toBe(2500);
    expect(toMinor('25,5')).toBe(2550);
    expect(toMinor('0.07')).toBe(7);
    expect(toMinor('1.234')).toBeNull();
    expect(toMinor('-3')).toBeNull();
    expect(toMinor('')).toBeNull();
  });
  it('formats money', () => {
    expect(diroMoney(2550, 'EUR')).toBe('€25.50');
  });
  it('never shows pending as paid', () => {
    expect(diroIsPaid('pending')).toBe(false);
    expect(diroIsPaid('authorized')).toBe(false);
    expect(diroIsPaid('partially_refunded')).toBe(true);
    expect(statusLabel('pending')).toBe('Waiting for payer');
  });
  it('works out what can be refunded', () => {
    expect(refundable({ status: 'paid', amount: 1000, amountRefunded: 300, amountDisputed: 0 })).toBe(700);
    expect(refundable({ status: 'pending', amount: 1000, amountRefunded: 0, amountDisputed: 0 })).toBe(0);
    expect(refundable({ status: 'disputed', amount: 1000, amountRefunded: 0, amountDisputed: 1000 })).toBe(0);
  });
});
