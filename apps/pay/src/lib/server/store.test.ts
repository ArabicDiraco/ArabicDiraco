import { describe, expect, it } from 'vitest';
import { fromApi, mergeReceipts, type Receipt } from './store';

const receipt = (id: string, createdAtUtc: string): Receipt => ({
  id, createdAtUtc, status: 'Test', amount: 10, currency: 'EUR', reference: 'INV-1', payerName: 'A', payerEmail: 'a@example.com', note: ''
});

describe('fromApi', () => {
  it('reads a backend receipt, with a UTC time even without a zone', () => {
    const r = fromApi({
      id: 'DP-0123456789', amount: 250.5, currency: 'AED', reference: 'INV-9', payerName: 'B', payerEmail: 'b@example.com',
      note: '', status: 'test', createdAtUtc: '2026-12-11T10:00:00.123'
    });
    expect(r).toMatchObject({ id: 'DP-0123456789', amount: 250.5, currency: 'AED', status: 'Test', createdAtUtc: '2026-12-11T10:00:00.123Z' });
  });

  it('refuses an answer it does not understand', () => {
    expect(fromApi({ id: 'DP-0123456789', amount: 1, currency: 'GBP', createdAtUtc: '2026-12-11T10:00:00Z' } as never)).toBeNull();
    expect(fromApi({ id: 5, amount: 1, currency: 'EUR', createdAtUtc: '2026-12-11T10:00:00Z' } as never)).toBeNull();
  });
});

describe('mergeReceipts', () => {
  it('keeps each receipt once, newest first', () => {
    const a = receipt('DP-A', '2026-12-01T00:00:00.000Z');
    const b = receipt('DP-B', '2026-12-03T00:00:00.000Z');
    const c = receipt('DP-C', '2026-12-02T00:00:00.000Z');
    expect(mergeReceipts([a, b], [b, c]).map((r) => r.id)).toEqual(['DP-B', 'DP-C', 'DP-A']);
  });
});
