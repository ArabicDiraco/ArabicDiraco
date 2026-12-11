import type { BrokerageMoney, BrokerageOrder, BrokerageOrderStatus } from '@arabicdiraco/sdk';

/** Practice money in its own currency, e.g. "$1,234.56". The amount comes from the API's ledger; nothing is worked out here. */
export function money(m: BrokerageMoney | null | undefined): string {
  if (!m || !Number.isFinite(m.amount)) return '—';
  return m.amount.toLocaleString('en-US', {
    style: 'currency',
    currency: m.currency || 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/** A share count: whole numbers stay whole, fractions keep up to 6 digits. */
export function shares(q: number | null | undefined): string {
  if (q === null || q === undefined || !Number.isFinite(q)) return '—';
  return q.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

const STATUS: Record<BrokerageOrderStatus | string, string> = {
  new: 'Sending',
  accepted: 'Open',
  triggered: 'Triggered',
  partially_filled: 'Part filled',
  filled: 'Filled',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
  expired: 'Expired'
};

export function orderStatus(status: string): string {
  return STATUS[status] ?? status.replace(/_/g, ' ');
}

/** "Buy · Market", "Sell · Limit $120.00", "Buy · Stop $95.00 · Limit $94.50" */
export function orderKind(o: Pick<BrokerageOrder, 'side' | 'type' | 'limitPrice' | 'stopPrice'>, price: (n: number) => string): string {
  const parts = [o.side === 'buy' ? 'Buy' : 'Sell'];
  if (o.type === 'market') parts.push('Market');
  if (o.stopPrice != null) parts.push(`Stop ${price(o.stopPrice)}`);
  if (o.limitPrice != null) parts.push(`Limit ${price(o.limitPrice)}`);
  return parts.join(' · ');
}

/** "1 share", "2.5 shares" */
export function shareCount(q: number | null | undefined): string {
  return `${shares(q)} ${q === 1 ? 'share' : 'shares'}`;
}

export function when(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}
