import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { BrokerageOrderInput, BrokerageOrderSide, BrokerageOrderType, BrokerageTimeInForce } from '@arabicdiraco/sdk';
import { formNumber, PRACTICE_SYMBOL, practiceAccess, practiceFailure, practiceInstrument } from '$lib/server/invest/practice';
import {
  cancelDiracoAppOrder,
  checkUserDiracoBankAccount,
  createDiracoAppOrder,
  diracoPayUrl,
  listDiracoAppOrders,
  verifyAndLinkDiracoBankAccount
} from '$lib/server/diracoBank';
import { canLogIn } from '$lib/server/loginWays';
import type { PracticeAccess } from '$lib/invest/access';
import type { TicketInput } from '$lib/invest/ticket';
import { catalogEntry } from '$lib/markets/catalog';
import { stocksAvailable } from '$lib/server/markets/stocks';
import { isWatched } from '$lib/server/markets/watchlist';

export const load: PageServerLoad = async ({ params, url, locals, depends, setHeaders }) => {
  depends('invest:instrument');
  depends('markets:watchlist');
  setHeaders({ 'cache-control': 'private, no-store' });
  const symbol = params.symbol.toUpperCase();
  if (symbol !== params.symbol) throw redirect(301, `/invest/${encodeURIComponent(symbol)}${url.search}`);
  if (!PRACTICE_SYMBOL.test(symbol)) throw error(404, 'This instrument is not in the practice market.');

  const accountPromise = practiceAccess(locals).catch(() => ({
    access: { state: 'no-api', note: 'UNAVAILABLE' } as PracticeAccess,
    portfolio: null
  }));
  const bankPromise = checkUserDiracoBankAccount(locals.user).catch(() => ({ hasAccount: false }));
  const appOrdersPromise = locals.user ? listDiracoAppOrders(locals.user.id, symbol).catch(() => []) : Promise.resolve([]);
  const watchedPromise = locals.user ? isWatched(locals.user.id, 'stock', symbol).catch(() => false) : Promise.resolve(false);

  const detail = await practiceInstrument(locals.arabicdiraco, symbol);
  const [{ access, portfolio }, diracoBank, appOrders, watched] = await Promise.all([
    accountPromise,
    bankPromise,
    appOrdersPromise,
    watchedPromise
  ]);

  return {
    symbol,
    detail,
    watched,
    realMarket: stocksAvailable() && catalogEntry(symbol) ? `/markets/stocks/${encodeURIComponent(symbol)}` : null,
    signedIn: !!locals.user,
    canLogIn: canLogIn(),
    diracoBank,
    diracoPayUrl: diracoPayUrl(),
    appOrders,
    access,
    account: portfolio
      ? {
          status: portfolio.account.status,
          buyingPower: portfolio.buyingPower,
          position: portfolio.positions.find((p) => p.symbol === symbol) ?? null
        }
      : null,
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
  stopLossPrice: number | null;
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

  // Stop-loss: required for stop / stop_limit orders, optional protection on market / limit orders.
  let stopLossPrice: number | null = null;
  if (ticket.stopPrice) {
    const price = formNumber(ticket.stopPrice);
    if (!price) fields.stopPrice = 'Enter a valid stop-loss price above zero.';
    else {
      stopLossPrice = price;
      order.stopPrice = price;
    }
  } else if (type === 'stop' || type === 'stop_limit') {
    fields.stopPrice = 'Enter your stop-loss price.';
  }

  const clientOrderId = String(form.get('clientOrderId') ?? '');
  if (CLIENT_ORDER_ID.test(clientOrderId)) order.clientOrderId = clientOrderId;
  return { ticket, order: Object.keys(fields).length ? null : order, stopLossPrice, fields };
}

function symbolOf(params: { symbol: string }) {
  const symbol = params.symbol.toUpperCase();
  return PRACTICE_SYMBOL.test(symbol) ? symbol : null;
}

export const actions: Actions = {
  /** Checks & links the signed-in user's Diraco bank account so orders can be sent to the Diraco app. */
  linkBank: async ({ locals }) => {
    if (!locals.user) {
      return fail(401, { action: 'linkBank', message: 'Please sign in first.' });
    }
    const diracoBank = await verifyAndLinkDiracoBankAccount(locals.user);
    return { action: 'linkBank', diracoBank };
  },

  /** Creates an order (with optional or required stop-loss) and sends it to the user's Diraco app. */
  sendToApp: async ({ locals, request, params }) => {
    if (!locals.user) {
      return fail(401, { action: 'sendToApp', message: 'Please sign in first.', fields: {} });
    }
    const symbol = symbolOf(params);
    const formData = await request.formData();
    const { ticket, order, stopLossPrice, fields } = readTicket(formData, symbol ?? '');

    if (!symbol) {
      return fail(404, { action: 'sendToApp', ticket, message: 'This instrument is not available.', fields: {} });
    }

    const bank = await checkUserDiracoBankAccount(locals.user);
    if (!bank.hasAccount) {
      return fail(403, {
        action: 'sendToApp',
        ticket,
        message: 'Open a Diraco bank account first to send orders to the Diraco app.',
        fields: {}
      });
    }

    if (!order) {
      return fail(400, {
        action: 'sendToApp',
        ticket,
        message: Object.values(fields)[0],
        fields
      });
    }

    const instrumentName = String(formData.get('instrumentName') ?? symbol).slice(0, 120);
    const estimatedPrice = formNumber(String(formData.get('estimatedPrice') ?? ''));

    const appOrder = await createDiracoAppOrder({
      userId: locals.user.id,
      symbol,
      instrumentName,
      side: order.side,
      orderType: order.type ?? 'market',
      quantity: order.quantity ?? null,
      notional: order.notional ?? null,
      limitPrice: order.limitPrice ?? null,
      stopLossPrice,
      estimatedPrice,
      timeInForce: order.timeInForce ?? 'day'
    });

    return { action: 'sendToApp', ticket, appOrder };
  },

  /** Cancels a pending order previously sent to the Diraco app. */
  cancelAppOrder: async ({ locals, request }) => {
    if (!locals.user) {
      return fail(401, { action: 'cancelAppOrder', message: 'Please sign in first.' });
    }
    const formData = await request.formData();
    const orderId = String(formData.get('orderId') ?? '').trim();
    if (!orderId) return fail(400, { action: 'cancelAppOrder', message: 'Missing order ID.' });
    await cancelDiracoAppOrder(locals.user.id, orderId);
    return { action: 'cancelAppOrder', cancelledId: orderId };
  },

  /** Legacy practice preview action (kept when API session is active). */
  preview: async ({ locals, request, params }) => {
    const symbol = symbolOf(params);
    const { ticket, order, fields } = readTicket(await request.formData(), symbol ?? '');
    if (!locals.accessToken)
      return fail(401, { action: 'preview', ticket, message: 'Please sign in again.', fields: {} });
    if (!symbol)
      return fail(404, { action: 'preview', ticket, message: 'This instrument is not in the practice market.', fields: {} });
    if (!order)
      return fail(400, { action: 'preview', ticket, message: Object.values(fields)[0], fields });
    try {
      const preview = await locals.arabicdiraco.brokerage.preview(order);
      return { action: 'preview', ticket, preview };
    } catch (err) {
      const f = practiceFailure(err);
      return fail(f.status, { action: 'preview', ticket, message: f.message, fields: f.fields });
    }
  },

  /** Legacy practice place action (kept when API session is active). */
  place: async ({ locals, request, params }) => {
    const symbol = symbolOf(params);
    const { ticket, order, fields } = readTicket(await request.formData(), symbol ?? '');
    if (!locals.accessToken)
      return fail(401, { action: 'place', ticket, message: 'Please sign in again.', fields: {} });
    if (!symbol)
      return fail(404, { action: 'place', ticket, message: 'This instrument is not in the practice market.', fields: {} });
    if (!order)
      return fail(400, { action: 'place', ticket, message: Object.values(fields)[0], fields });
    try {
      const placed = await locals.arabicdiraco.brokerage.place(order);
      return { action: 'place', ticket, order: placed };
    } catch (err) {
      const f = practiceFailure(err);
      return fail(f.status, { action: 'place', ticket, message: f.message, fields: f.fields });
    }
  }
};
