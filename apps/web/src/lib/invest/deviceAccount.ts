import type {
  BrokerageActivityLine,
  BrokerageMoney,
  BrokerageOrder,
  BrokerageOrderSide,
  BrokerageOrderStatus,
  BrokerageOrderType,
  BrokeragePortfolio,
  BrokerageTimeInForce
} from '@arabicdiraco/sdk';
import { endOfDay, firstPrice, simInstrument, tradingDay } from './simMarket';

/**
 * A practice account kept in the visitor's own browser, for a website without an API: practice dollars, orders and
 * holdings at the made-up prices of `simMarket`. The rules are those of the API (`BrokerageMath.cs`): 0.1% costs with
 * at least $1, at most $50,000 an order, and a buy order holds its money back until it is done.
 *
 * Nothing here changes what it is given: every step returns a new account. Money is in cents.
 */
export const START_MONEY = 10_000_00;
export const MOST_ADDED = 100_000_00;
const MOST_ORDER = 50_000_00;
const MOST_OPEN = 50;
const KEEP_CLOSED = 100;
const KEEP_ACTIVITY = 200;
const SHARE_PARTS = 10_000;

export interface OrderInput {
  symbol: string;
  side: BrokerageOrderSide;
  type: BrokerageOrderType;
  timeInForce: BrokerageTimeInForce;
  /** A number of shares, or for a market order an amount in dollars. */
  quantity?: number;
  notional?: number;
  limitPrice?: number;
  stopPrice?: number;
}

interface DeviceOrder {
  id: string;
  symbol: string;
  side: BrokerageOrderSide;
  type: BrokerageOrderType;
  timeInForce: BrokerageTimeInForce;
  quantity: number;
  limitPrice: number | null;
  stopPrice: number | null;
  status: BrokerageOrderStatus;
  /** What it was bought or sold for. */
  price: number | null;
  value: number;
  fee: number;
  /** Money held back while a buy order is open. */
  held: number;
  reason: string | null;
  at: number;
  closedAt: number | null;
}

interface Activity {
  number: number;
  type: 'deposit' | 'withdrawal' | 'trade';
  text: string;
  at: number;
  cash: number;
  symbol?: string;
  quantity?: number;
}

export interface DeviceAccount {
  version: 1;
  openedAt: number;
  cash: number;
  /** All practice money ever put in. */
  added: number;
  holdings: Record<string, { quantity: number; cost: number }>;
  orders: DeviceOrder[];
  activity: Activity[];
  /** Counts orders and activity, so each has its own number. */
  count: number;
  /** Open orders were compared with every price up to this moment. */
  checkedAt: number;
}

const dollars = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const shareRound = (q: number) => Math.round(q * SHARE_PARTS) / SHARE_PARTS;
const valueOf = (quantity: number, price: number) => Math.round(quantity * price * 100);
const feeOf = (value: number) => (value > 0 ? Math.max(Math.round(value / 1000), 100) : 0);
const isOpen = (o: DeviceOrder) => o.status === 'accepted' || o.status === 'triggered';
const heldMoney = (a: DeviceAccount) => a.orders.reduce((sum, o) => sum + (isOpen(o) ? o.held : 0), 0);
const heldShares = (a: DeviceAccount, symbol: string) =>
  shareRound(a.orders.reduce((sum, o) => sum + (isOpen(o) && o.side === 'sell' && o.symbol === symbol ? o.quantity : 0), 0));

export function openAccount(now = Date.now()): DeviceAccount {
  return {
    version: 1,
    openedAt: now,
    cash: START_MONEY,
    added: START_MONEY,
    holdings: {},
    orders: [],
    activity: [{ number: 1, type: 'deposit', text: 'Practice money to start with', at: now, cash: START_MONEY }],
    count: 1,
    checkedAt: now
  };
}

/** What was kept in the browser, or null when there is nothing usable. */
export function readAccount(text: string | null): DeviceAccount | null {
  try {
    const a = JSON.parse(text ?? 'null') as DeviceAccount | null;
    const fine = a?.version === 1 && Number.isFinite(a.cash) && Number.isFinite(a.checkedAt) && Array.isArray(a.orders) && Array.isArray(a.activity) && !!a.holdings;
    return fine ? a : null;
  } catch {
    return null;
  }
}

// ---------- orders ----------

export interface OrderCheck {
  quantity: number;
  price: number;
  value: number;
  fee: number;
  /** What a buy costs and what a sale brings in, with the costs. */
  total: number;
  held: number;
  /** Per field why the order can't be placed; `order` when it isn't about one field. */
  problems: Record<string, string>;
}

export function checkOrder(a: DeviceAccount, input: OrderInput, now = Date.now()): OrderCheck {
  const problems: Record<string, string> = {};
  const say = (field: string, text: string) => void (problems[field] ??= text);
  const current = simInstrument(input.symbol, now)?.quote?.price ?? 0;
  if (!current) say('order', 'This one is not in the practice market.');

  const needsLimit = input.type === 'limit' || input.type === 'stop_limit';
  const needsStop = input.type === 'stop' || input.type === 'stop_limit';
  for (const [field, needed, price, text] of [
    ['limitPrice', needsLimit, input.limitPrice, 'Enter the limit price.'],
    ['stopPrice', needsStop, input.stopPrice, 'Enter the stop price.']
  ] as const) {
    if (!needed) continue;
    if (!price || price <= 0) say(field, text);
    else if (current && Math.abs(price - current) > current / 2) say(field, `Stay within 50% of the price now (${dollars(current * 100)}).`);
  }
  // As the API does it: worked out at the price the order names, or the price now.
  const price = (needsLimit ? input.limitPrice : needsStop ? input.stopPrice : current) || current;

  let quantity = 0;
  if (input.type === 'market' && input.notional !== undefined) {
    if (!(input.notional > 0)) say('notional', 'Enter an amount above zero.');
    else if (current) {
      quantity = Math.floor((input.notional / current) * SHARE_PARTS + 1e-6) / SHARE_PARTS;
      if (!quantity) say('notional', 'This amount is too small for this price.');
    }
  } else if (!(input.quantity! > 0)) say('quantity', 'Enter a number of shares above zero.');
  else if (Math.abs(shareRound(input.quantity!) - input.quantity!) > 1e-9) say('quantity', 'Use at most 4 decimals.');
  else quantity = shareRound(input.quantity!);

  const amountField = input.notional !== undefined && input.type === 'market' ? 'notional' : 'quantity';
  const value = valueOf(quantity, price);
  const fee = feeOf(value);
  if (value > MOST_ORDER) say(amountField, `One order can be ${dollars(MOST_ORDER)} at most.`);
  if (a.orders.filter(isOpen).length >= MOST_OPEN) say('order', `You have ${MOST_OPEN} open orders. Cancel one first.`);

  let held = 0;
  if (input.side === 'buy') {
    // The price can move a bit before the order is done.
    const worst = valueOf(quantity, needsLimit ? price : Math.max(price, current) * (input.type === 'market' ? 1 : 1.05));
    held = worst + feeOf(worst);
    const free = a.cash - heldMoney(a);
    if (held > free) say(amountField, `You have ${dollars(Math.max(0, free))} of practice money left, and this order needs ${dollars(held)}.`);
  } else {
    const free = shareRound((a.holdings[input.symbol]?.quantity ?? 0) - heldShares(a, input.symbol));
    if (free <= 0) say(amountField, 'You have no shares of this one to sell.');
    else if (quantity > free) say(amountField, `You can sell ${free} at most.`);
  }
  return { quantity, price, value, fee, total: input.side === 'buy' ? value + fee : value - fee, held, problems };
}

function log(a: DeviceAccount, entry: Omit<Activity, 'number'>): void {
  a.activity.push({ number: ++a.count, ...entry });
  a.activity.sort((x, y) => x.at - y.at || x.number - y.number);
  if (a.activity.length > KEEP_ACTIVITY) a.activity.splice(0, a.activity.length - KEEP_ACTIVITY);
}

function close(a: DeviceAccount, o: DeviceOrder, status: BrokerageOrderStatus, at: number, reason: string | null = null): void {
  Object.assign(o, { status, closedAt: at, held: 0, reason });
  const closed = a.orders.filter((x) => !isOpen(x));
  if (closed.length > KEEP_CLOSED) {
    closed.sort((x, y) => x.closedAt! - y.closedAt!);
    const old = new Set(closed.slice(0, closed.length - KEEP_CLOSED));
    a.orders = a.orders.filter((x) => !old.has(x));
  }
}

function fill(a: DeviceAccount, o: DeviceOrder, price: number, at: number): void {
  const value = valueOf(o.quantity, price);
  const fee = feeOf(value);
  const buy = o.side === 'buy';
  const holding = a.holdings[o.symbol] ?? { quantity: 0, cost: 0 };
  if (buy && value + fee > a.cash) return close(a, o, 'rejected', at, 'There was not enough practice money when the price was reached.');
  if (!buy && o.quantity > holding.quantity) return close(a, o, 'rejected', at, 'You no longer had these shares.');

  if (buy) {
    a.holdings[o.symbol] = { quantity: shareRound(holding.quantity + o.quantity), cost: holding.cost + value + fee };
    a.cash -= value + fee;
  } else {
    const left = shareRound(holding.quantity - o.quantity);
    if (left > 0) a.holdings[o.symbol] = { quantity: left, cost: holding.cost - Math.round((holding.cost * o.quantity) / holding.quantity) };
    else delete a.holdings[o.symbol];
    a.cash += value - fee;
  }
  Object.assign(o, { price, value, fee });
  close(a, o, 'filled', at);
  log(a, {
    type: 'trade',
    text: `${buy ? 'Bought' : 'Sold'} ${o.quantity} ${o.symbol} at ${dollars(price * 100)}, costs ${dollars(fee)}`,
    at,
    cash: buy ? -(value + fee) : value - fee,
    symbol: o.symbol,
    quantity: buy ? o.quantity : -o.quantity
  });
}

/** Compares the open orders with every price since the last time, also of the days nobody looked. */
export function settle(before: DeviceAccount, now = Date.now()): DeviceAccount {
  if (now <= before.checkedAt) return before;
  if (!before.orders.some(isOpen)) return { ...before, checkedAt: now };
  const a = structuredClone(before);
  const done: { o: DeviceOrder; at: number; price: number | null }[] = [];
  for (const o of a.orders.filter(isOpen)) {
    const until = o.timeInForce === 'day' ? Math.min(now, endOfDay(tradingDay(o.at)) - 1) : now;
    let from = Math.max(a.checkedAt, o.at);
    let hit: ReturnType<typeof firstPrice> = null;
    if (o.stopPrice !== null && o.status === 'accepted') {
      hit = firstPrice(o.symbol, from, until, (p) => (o.side === 'buy' ? p >= o.stopPrice! : p <= o.stopPrice!));
      if (hit) {
        o.status = 'triggered';
        // From here on a stop limit order is a limit order, at this same price already.
        from = hit.at - 1;
      }
    }
    if (o.limitPrice !== null && (o.stopPrice === null || o.status === 'triggered')) {
      hit = firstPrice(o.symbol, from, until, (p) => (o.side === 'buy' ? p <= o.limitPrice! : p >= o.limitPrice!));
    }
    if (hit) done.push({ o, ...hit });
    else if (until < now) done.push({ o, at: until + 1, price: null });
  }
  for (const { o, at, price } of done.sort((x, y) => x.at - y.at)) {
    if (price === null) close(a, o, 'expired', at);
    else fill(a, o, price, at);
  }
  a.checkedAt = now;
  return a;
}

/** Null when `checkOrder` finds a problem. An order whose price is there already is done at once. */
export function placeOrder(before: DeviceAccount, input: OrderInput, now = Date.now()): { account: DeviceAccount; order: BrokerageOrder } | null {
  const check = checkOrder(before, input, now);
  if (Object.keys(check.problems).length) return null;
  const a = structuredClone(before);
  const price = simInstrument(input.symbol, now)!.quote!.price;
  const o: DeviceOrder = {
    id: `d${++a.count}`,
    symbol: input.symbol,
    side: input.side,
    type: input.type,
    timeInForce: input.timeInForce,
    quantity: check.quantity,
    limitPrice: input.type === 'limit' || input.type === 'stop_limit' ? input.limitPrice! : null,
    stopPrice: input.type === 'stop' || input.type === 'stop_limit' ? input.stopPrice! : null,
    status: 'accepted',
    price: null,
    value: 0,
    fee: 0,
    held: check.held,
    reason: null,
    at: now,
    closedAt: null
  };
  a.orders.push(o);
  const buy = o.side === 'buy';
  if (o.stopPrice !== null && (buy ? price >= o.stopPrice : price <= o.stopPrice)) o.status = 'triggered';
  const waitsForStop = o.stopPrice !== null && o.status !== 'triggered';
  const waitsForLimit = o.limitPrice !== null && (buy ? price > o.limitPrice : price < o.limitPrice);
  if (!waitsForStop && !waitsForLimit) fill(a, o, price, now);
  return { account: a, order: toOrder(a.orders.find((x) => x.id === o.id) ?? o) };
}

export function cancelOrder(before: DeviceAccount, id: string, now = Date.now()): DeviceAccount {
  const a = structuredClone(before);
  const o = a.orders.find((x) => x.id === id && isOpen(x));
  if (o) close(a, o, 'cancelled', now);
  return a;
}

/** Puts practice money in (or takes it out, below zero). Gives the reason when that can't be done. */
export function moveMoney(before: DeviceAccount, cents: number, now = Date.now()): { account: DeviceAccount } | { problem: string } {
  const free = before.cash - heldMoney(before);
  if (cents > 0 && before.added + cents > MOST_ADDED) return { problem: `You can add ${dollars(Math.max(0, MOST_ADDED - before.added))} more. To practise with a clean slate, start again below.` };
  if (cents < 0 && -cents > free) return { problem: `You can take out ${dollars(Math.max(0, free))} at most.` };
  const a = structuredClone(before);
  a.cash += cents;
  if (cents > 0) a.added += cents;
  log(a, { type: cents > 0 ? 'deposit' : 'withdrawal', text: cents > 0 ? 'Practice money added' : 'Practice money taken out', at: now, cash: cents });
  return { account: a };
}

// ---------- the way the pages show it ----------

const money = (cents: number): BrokerageMoney => ({ minor: cents, currency: 'USD', amount: cents / 100 });
const iso = (t: number) => new Date(t).toISOString();

function toOrder(o: DeviceOrder): BrokerageOrder {
  return {
    id: o.id,
    clientOrderId: o.id,
    accountNumber: '',
    symbol: o.symbol,
    instrumentName: simInstrument(o.symbol)?.name ?? o.symbol,
    side: o.side,
    type: o.type,
    timeInForce: o.timeInForce,
    quantity: o.quantity,
    limitPrice: o.limitPrice,
    stopPrice: o.stopPrice,
    status: o.status,
    filledQuantity: o.status === 'filled' ? o.quantity : 0,
    averageFillPrice: o.price,
    filledValue: money(o.value),
    fees: money(o.fee),
    reserved: money(o.held),
    rejectReason: o.reason,
    tradingDay: iso(o.at).slice(0, 10),
    placedBy: 'customer',
    createdAtUtc: iso(o.at),
    closedAtUtc: o.closedAt === null ? null : iso(o.closedAt),
    canCancel: isOpen(o),
    canModify: false,
    version: 1
  };
}

export interface AccountView {
  portfolio: BrokeragePortfolio;
  openOrders: BrokerageOrder[];
  recentOrders: BrokerageOrder[];
  activity: BrokerageActivityLine[];
}

export function viewAccount(a: DeviceAccount, now = Date.now()): AccountView {
  const held = heldMoney(a);
  let invested = 0;
  const positions = Object.entries(a.holdings).map(([symbol, h]) => {
    const i = simInstrument(symbol, now)!;
    const price = i.quote!.price;
    const value = valueOf(h.quantity, price);
    invested += value;
    return {
      instrumentId: i.id,
      symbol,
      name: i.name,
      currency: 'USD',
      quantity: h.quantity,
      reserved: heldShares(a, symbol),
      cost: money(h.cost),
      averageCost: h.cost / 100 / h.quantity,
      price,
      marketValue: money(value),
      unrealisedGain: money(value - h.cost),
      unrealisedGainPercent: h.cost ? Math.round(((value - h.cost) / h.cost) * 10_000) / 100 : 0,
      dayChangePercent: i.quote!.changePercent
    };
  });
  positions.sort((x, y) => y.marketValue.minor - x.marketValue.minor);
  const newest = (x: DeviceOrder, y: DeviceOrder) => (y.closedAt ?? y.at) - (x.closedAt ?? x.at);
  return {
    portfolio: {
      account: { id: 'device', number: '', mode: 'simulation', baseCurrency: 'USD', status: 'active', statusReason: null, openedAtUtc: iso(a.openedAt) },
      cash: [{ currency: 'USD', balance: money(a.cash), reserved: money(held), available: money(a.cash - held) }],
      positions,
      totalValue: money(a.cash + invested),
      investedValue: money(invested),
      buyingPower: money(a.cash - held),
      mode: 'simulation',
      notice: 'Practice money, made-up prices. Nothing here is real, and nothing can be paid out.'
    },
    openOrders: a.orders.filter(isOpen).sort(newest).map(toOrder),
    recentOrders: a.orders.filter((o) => !isOpen(o)).sort(newest).slice(0, 10).map(toOrder),
    activity: [...a.activity]
      .reverse()
      .slice(0, 30)
      .flatMap((e): BrokerageActivityLine[] => {
        const line = { entryNumber: e.number, type: e.type, description: e.text, atUtc: iso(e.at), currency: 'USD' };
        const cash = { ...line, book: 'cash', cash: money(e.cash) };
        return e.symbol ? [cash, { ...line, book: 'securities', symbol: e.symbol, quantity: e.quantity }] : [cash];
      })
  };
}
