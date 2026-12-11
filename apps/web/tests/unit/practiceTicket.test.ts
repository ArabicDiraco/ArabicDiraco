import { describe, expect, it } from 'vitest';
import { ArabicDiracoApiError } from '@arabicdiraco/sdk';
import { formNumber, practiceFailure } from '../../src/lib/server/invest/practice';
import { ticketSignature, type TicketInput } from '../../src/lib/invest/ticket';
import { accessText } from '../../src/lib/invest/access';
import { orderKind, shareCount } from '../../src/lib/invest/format';

const base: TicketInput = { side: 'buy', type: 'market', timeInForce: 'day', by: 'shares', quantity: '3', notional: '', limitPrice: '', stopPrice: '' };

describe('practice ticket', () => {
  it('a preview only matches the ticket it checked', () => {
    const sig = ticketSignature(base);
    expect(ticketSignature({ ...base, quantity: ' 3 ' })).toBe(sig);
    // fields the order type does not use do not count
    expect(ticketSignature({ ...base, limitPrice: '100', notional: '50' })).toBe(sig);
    expect(ticketSignature({ ...base, quantity: '4' })).not.toBe(sig);
    expect(ticketSignature({ ...base, side: 'sell' })).not.toBe(sig);
    // an amount only counts for market orders
    expect(ticketSignature({ ...base, type: 'limit', by: 'amount', limitPrice: '10' })).toBe(ticketSignature({ ...base, type: 'limit', limitPrice: '10' }));
  });

  it('reads positive numbers from form fields only', () => {
    expect(formNumber('1,250.50')).toBe(1250.5);
    expect(formNumber(' 7 ')).toBe(7);
    expect(formNumber('0')).toBeNull();
    expect(formNumber('-5')).toBeNull();
    expect(formNumber('abc')).toBeNull();
    expect(formNumber(null)).toBeNull();
  });

  it('turns API refusals into form messages without internals', () => {
    const invalid = new ArabicDiracoApiError(400, { code: 'VALIDATION_ERROR', message: 'Check the order.', details: { Quantity: ['Use whole shares.'] } });
    expect(practiceFailure(invalid)).toEqual({ status: 400, message: 'Use whole shares.', fields: { quantity: 'Use whole shares.' } });
    const paused = new ArabicDiracoApiError(409, { code: 'TRADING_PAUSED', message: 'Trading is paused. Try again later.' });
    expect(practiceFailure(paused).message).toBe('Trading is paused. Try again later.');
    const broken = new ArabicDiracoApiError(500, { code: 'INTERNAL', message: 'NullReferenceException at Foo.Bar' });
    expect(practiceFailure(broken).message).not.toContain('Exception');
    expect(practiceFailure(new ArabicDiracoApiError(401, { code: 'UNAUTHORIZED', message: 'x' })).message).toBe('Please sign in again.');
    expect(practiceFailure(new Error('network')).status).toBe(503);
  });

  it('explains each reason the API gave for no practice access', () => {
    expect(accessText('STAFF_ACCOUNT').signIn).toBe(false);
    expect(accessText('EMAIL_NOT_VERIFIED').signIn).toBe(true);
    expect(accessText('UNAVAILABLE').signIn).toBe(false);
    expect(accessText(null).signIn).toBe(true);
  });

  it('describes orders in plain words', () => {
    const p = (n: number) => `$${n.toFixed(2)}`;
    expect(orderKind({ side: 'buy', type: 'market', limitPrice: null, stopPrice: null }, p)).toBe('Buy · Market');
    expect(orderKind({ side: 'sell', type: 'stop_limit', limitPrice: 94.5, stopPrice: 95 }, p)).toBe('Sell · Stop $95.00 · Limit $94.50');
    expect(shareCount(1)).toBe('1 share');
    expect(shareCount(2.5)).toBe('2.5 shares');
  });
});
