import { describe, expect, it } from 'vitest';
import { search, suggest, type SearchablePayment } from './search';

const payment: SearchablePayment = {
  id: 'DP-7D2E311DAE',
  reference: 'INV-2026-0142',
  payerName: 'Test Company LLC',
  note: '',
  amount: 1250.5,
  currency: 'EUR',
  createdAtUtc: '2026-12-11T09:59:00.000Z'
};

describe('search', () => {
  it('returns nothing for an empty query', () => {
    expect(search('   ', [payment]).total).toBe(0);
  });

  it('finds help answers', () => {
    const r = search('currency', []);
    expect(r.help.map((h) => h.href)).toContain('/help#q2');
  });

  it('finds pages by keyword', () => {
    expect(search('receipts', []).pages.map((p) => p.href)).toContain('/payments');
  });

  it('finds the payer’s receipts by invoice or receipt number, ignoring case', () => {
    expect(search('inv-2026-0142', [payment]).payments).toHaveLength(1);
    expect(search('dp-7d2e', [payment]).payments).toHaveLength(1);
    expect(search('INV-9999', [payment]).payments).toHaveLength(0);
  });

  it('needs every word to match', () => {
    expect(search('wrong amount', []).help).toHaveLength(1);
    expect(search('wrong banana', []).total).toBe(0);
  });
});

describe('suggest', () => {
  it('links receipts, help and pages', () => {
    const s = suggest('receipt', [payment]);
    expect(s.q).toBe('receipt');
    expect(s.help.length).toBeGreaterThan(0);
    expect(s.pages.map((p) => p.href)).toContain('/payments');
    expect(suggest('INV-2026', [payment]).payments[0].href).toBe('/payments/DP-7D2E311DAE');
  });
});
