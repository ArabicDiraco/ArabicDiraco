import type { BrokerageOrderSide, BrokerageOrderType, BrokerageTimeInForce } from '@arabicdiraco/sdk';

/** The ticket as the visitor filled it in, echoed back so the form keeps its values. */
export interface TicketInput {
  side: BrokerageOrderSide;
  type: BrokerageOrderType;
  timeInForce: BrokerageTimeInForce;
  by: 'shares' | 'amount';
  quantity: string;
  notional: string;
  limitPrice: string;
  stopPrice: string;
}

/** What decides an order: the same signature means a preview still matches the ticket. */
export function ticketSignature(t: TicketInput): string {
  const by = t.type === 'market' ? t.by : 'shares';
  return [
    t.side,
    t.type,
    t.timeInForce,
    by,
    by === 'amount' ? t.notional.trim() : t.quantity.trim(),
    t.type === 'limit' || t.type === 'stop_limit' ? t.limitPrice.trim() : '',
    t.type === 'stop' || t.type === 'stop_limit' ? t.stopPrice.trim() : ''
  ].join('|');
}
