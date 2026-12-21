import { describe, expect, it } from 'vitest';
import { chooseCustomer, pickCustomer } from './bank';
import type { BankMembership } from '$lib/bank';

const m = (type: string, reference: string): BankMembership =>
  ({ customerId: reference, reference, type, displayName: reference, status: 'active', verificationStatus: 'verified', role: 'owner' });

describe('pickCustomer', () => {
  it('prefers the payer’s personal customer', () => {
    expect(pickCustomer([m('business', 'C-B'), m('personal', 'C-P')])?.reference).toBe('C-P');
  });
  it('falls back to the first customer, or none', () => {
    expect(pickCustomer([m('business', 'C-B')])?.reference).toBe('C-B');
    expect(pickCustomer([])).toBeNull();
  });
});

describe('chooseCustomer', () => {
  const list = [m('personal', 'C-P'), m('business', 'C-B')];
  it('uses the customer the switch chose, if the payer belongs to it', () => {
    expect(chooseCustomer(list, 'C-B')?.reference).toBe('C-B');
  });
  it('ignores a cookie for a customer the payer does not belong to', () => {
    expect(chooseCustomer(list, 'C-OTHER')?.reference).toBe('C-P');
    expect(chooseCustomer(list, undefined)?.reference).toBe('C-P');
  });
  it('never picks a closed customer from the cookie', () => {
    expect(chooseCustomer([m('personal', 'C-P'), { ...m('business', 'C-B'), status: 'closed' }], 'C-B')?.reference).toBe('C-P');
  });
});
