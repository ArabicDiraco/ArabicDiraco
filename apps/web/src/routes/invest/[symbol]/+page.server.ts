import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { BrokerageOrderInput, BrokerageOrderSide, BrokerageOrderType, BrokerageTimeInForce } from '@arabicdiraco/sdk';
import { formNumber, PRACTICE_SYMBOL, practiceAccess, practiceError, practiceFailure } from '$lib/server/invest/practice';
import type { PracticeAccess } from '$lib/invest/access';
import type { TicketInput } from '$lib/invest/ticket';
import { catalogEntry } from '$lib/markets/catalog';

export const load: PageServerLoad = async ({ params, url, locals, depends, setHeaders }) => {
  depends('invest:instrument');
  setHeaders({ 'cache-control': 'private, no-store' });
  const symbol = params.symbol.toUpperCase();
  if (symbol !== params.symbol) throw redirect(301, `/invest/${encodeURIComponent(symbol)}${url.search}`);
  if (!PRACTICE_SYMBOL.test(symbol)) throw error(404, 'This instrument is not in the practice market.');

  // The order ticket must never take the instrument page down with it: an account failure only changes the ticket.
  const accountPromise = practiceAccess(locals).catch(() => ({
    access: { state: 'no-api', note: 'UNAVAILABLE' } as PracticeAccess,
    portfolio: null
  }));
  let detail;
  try {
    detail = await locals.arabicdiraco.brokerage.instrument(symbol, 265);
  } catch (err) {
    practiceError(err);
  }
  const { access, portfolio } = await accountPromise;
  return {
    symbol,
    detail,
    // a link to the real market page, only for symbols the real-data pages know
    realMarket: catalogEntry(symbol) ? `/markets/stocks/${encodeURIComponent(symbol)}` : null,
    access,
    account: portfolio
      ? {
          status: portfolio.account.status,
          buyingPower: portfolio.buyingPower,
          position: portfolio.positions.find((p) => p.symbol === symbol) ?? null
        }
      : null,
    // Sent with the order: placing the same ticket twice (double click, retry) gives one order.
    orderKey: `web-${crypto.randomUUID()}`
  };
};

const SIDES: BrokerageOrderSide[] = ['buy', 'sell'];
const TYPES: BrokerageOrderType[] = ['market', 'limit', 'stop', 'stop_limit'];
const TIFS: BrokerageTimeInForce[] = ['day', 'gtc'];
const CLIENT_ORDER_ID = /^[A-Za-z0-9._:-]{1,64}$/;

function readTicket(
  form: FormData,
  symbol: string
): {
  ticket: TicketInput;
  order: BrokerageOrderInput | null;
  fields: Record<string, string>;
} {
  const text = (name: string) =>
    String(form.get(name) ?? '')
      .trim()
      .slice(0, 40);
  const pick = <T extends string>(value: string, allowed: T[], fallback: T) => (allowed.includes(value as T) ? (value as T) : fallback);
  const type = pick(text('type'), TYPES, 'market');
  const ticket: TicketInput = {
    side: pick(text('side'), SIDES, 'buy'),
    type,
    timeInForce: pick(text('timeInForce'), TIFS, 'day'),
    by: type === 'market' && text('by') === 'amount' ? 'amount' : 'shares',
    quantity: text('quantity'),
    notional: text('notional'),
    limitPrice: text('limitPrice'),
    stopPrice: text('stopPrice')
  };

  const fields: Record<string, string> = {};
  const order: BrokerageOrderInput = {
    symbol,
    side: ticket.side,
    type: ticket.type,
    timeInForce: ticket.timeInForce
  };
  if (ticket.by === 'amount') {
    const notional = formNumber(ticket.notional);
    if (!notional) fields.notional = 'Enter an amount above zero.';
    else order.notional = notional;
  } else {
    const quantity = formNumber(ticket.quantity);
    if (!quantity) fields.quantity = 'Enter a number of shares above zero.';
    else order.quantity = quantity;
  }
  if (type === 'limit' || type === 'stop_limit') {
    const price = formNumber(ticket.limitPrice);
    if (!price) fields.limitPrice = 'Enter the limit price.';
    else order.limitPrice = price;
  }
  if (type === 'stop' || type === 'stop_limit') {
    const price = formNumber(ticket.stopPrice);
    if (!price) fields.stopPrice = 'Enter the stop price.';
    else order.stopPrice = price;
  }
  const clientOrderId = String(form.get('clientOrderId') ?? '');
  if (CLIENT_ORDER_ID.test(clientOrderId)) order.clientOrderId = clientOrderId;
  return { ticket, order: Object.keys(fields).length ? null : order, fields };
}

function symbolOf(params: { symbol: string }) {
  const symbol = params.symbol.toUpperCase();
  return PRACTICE_SYMBOL.test(symbol) ? symbol : null;
}

export const actions: Actions = {
  /** Checks the order at the API (estimated value, fee, problems) without placing it. */
  preview: async ({ locals, request, params }) => {
    const symbol = symbolOf(params);
    const { ticket, order, fields } = readTicket(await request.formData(), symbol ?? '');
    if (!locals.accessToken)
      return fail(401, {
        action: 'preview',
        ticket,
        message: 'Please sign in again.',
        fields: {}
      });
    if (!symbol)
      return fail(404, {
        action: 'preview',
        ticket,
        message: 'This instrument is not in the practice market.',
        fields: {}
      });
    if (!order)
      return fail(400, {
        action: 'preview',
        ticket,
        message: Object.values(fields)[0],
        fields
      });
    try {
      const preview = await locals.arabicdiraco.brokerage.preview(order);
      return { action: 'preview', ticket, preview };
    } catch (err) {
      const f = practiceFailure(err);
      return fail(f.status, {
        action: 'preview',
        ticket,
        message: f.message,
        fields: f.fields
      });
    }
  },

  /** Places the practice order. The API checks everything again; the preview is only a help. */
  place: async ({ locals, request, params }) => {
    const symbol = symbolOf(params);
    const { ticket, order, fields } = readTicket(await request.formData(), symbol ?? '');
    if (!locals.accessToken)
      return fail(401, {
        action: 'place',
        ticket,
        message: 'Please sign in again.',
        fields: {}
      });
    if (!symbol)
      return fail(404, {
        action: 'place',
        ticket,
        message: 'This instrument is not in the practice market.',
        fields: {}
      });
    if (!order)
      return fail(400, {
        action: 'place',
        ticket,
        message: Object.values(fields)[0],
        fields
      });
    try {
      const placed = await locals.arabicdiraco.brokerage.place(order);
      return { action: 'place', ticket, order: placed };
    } catch (err) {
      const f = practiceFailure(err);
      return fail(f.status, {
        action: 'place',
        ticket,
        message: f.message,
        fields: f.fields
      });
    }
  }
};
