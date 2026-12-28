import { describe, expect, it } from 'vitest';
import { cancelOrder, checkOrder, moveMoney, openAccount, placeOrder, readAccount, settle, START_MONEY, viewAccount, type DeviceAccount, type OrderInput } from '$lib/invest/deviceAccount';
import { endOfDay, firstPrice, HISTORY_DAYS, simDetail, simInstrument, simInstruments, tradingDay } from '$lib/invest/simMarket';

const HOUR = 3_600_000;
const NOON = Date.UTC(2026, 11, 16, 12); // a Wednesday
const priceAt = (symbol: string, t: number) => simInstrument(symbol, t)!.quote!.price;
const order = (o: Partial<OrderInput> = {}): OrderInput => ({ symbol: 'KO', side: 'buy', type: 'market', timeInForce: 'gtc', quantity: 2, ...o });
const place = (a: DeviceAccount, o: Partial<OrderInput>, t = NOON) => {
  const done = placeOrder(a, order(o), t);
  if (!done) throw new Error(JSON.stringify(checkOrder(a, order(o), t).problems));
  return done;
};

describe('the practice market', () => {
  it('gives the same prices for the same moment, and says they are simulated', () => {
    const list = simInstruments(NOON);
    expect(list).toHaveLength(24);
    expect(simInstruments(NOON)).toEqual(list);
    for (const i of list) {
      expect(i.quote!.source).toBe('simulated');
      expect(i.quote!.price).toBeGreaterThan(1);
      expect(Math.abs(i.quote!.changePercent!)).toBeLessThan(15);
      expect(Date.parse(i.quote!.atUtc)).toBeLessThanOrEqual(NOON);
    }
    expect(simInstrument('NOPE')).toBeNull();
  });

  it('has a bar for every weekday, which fits the prices of that day', () => {
    const { bars, instrument, high52w, low52w } = simDetail('AAPL', NOON)!;
    expect(bars).toHaveLength(HISTORY_DAYS);
    expect(bars.at(-1)).toMatchObject({ day: '2026-12-16', close: instrument.quote!.price });
    expect(bars.every((b) => ![0, 6].includes(new Date(b.day).getUTCDay()))).toBe(true);
    expect(bars.every((b) => b.low <= Math.min(b.open, b.close) && b.high >= Math.max(b.open, b.close))).toBe(true);
    expect(high52w!).toBeGreaterThan(low52w!);
    const day = tradingDay(NOON - 24 * HOUR);
    const start = endOfDay(day - 1);
    const seen = Array.from({ length: 24 * 60 }, (_, m) => priceAt('AAPL', start + m * 60_000));
    const bar = bars.at(-2)!;
    expect(seen[0]).toBe(bar.open);
    expect(Math.max(...seen)).toBeLessThanOrEqual(bar.high);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(bar.low);
  });

  it('counts the weekend as Monday', () => {
    const saturday = Date.UTC(2026, 11, 19, 3);
    expect(tradingDay(saturday)).toBe(tradingDay(Date.UTC(2026, 11, 21, 23)));
    expect(tradingDay(saturday)).toBe(tradingDay(Date.UTC(2026, 11, 18, 23, 59)) + 1);
    expect(simDetail('KO', saturday)!.bars.at(-1)!.day).toBe('2026-12-21');
  });

  it('finds the first moment a price is reached', () => {
    const now = priceAt('TSLA', NOON);
    const later = NOON + 6 * 24 * HOUR;
    const hit = firstPrice('TSLA', NOON, later, (p) => p >= now * 1.01) ?? firstPrice('TSLA', NOON, later, (p) => p <= now * 0.99);
    expect(hit).not.toBeNull();
    expect(priceAt('TSLA', hit!.at)).toBe(hit!.price);
    expect(Math.abs(priceAt('TSLA', hit!.at - 1) / now - 1)).toBeLessThan(0.01);
    expect(firstPrice('TSLA', NOON, NOON, () => true)).toBeNull();
  });
});

describe('the practice account in the browser', () => {
  it('buys and sells at the price of that moment, with the costs', () => {
    const price = priceAt('KO', NOON);
    const { account, order: bought } = place(openAccount(NOON), { quantity: 10 });
    const value = Math.round(price * 1000);
    const fee = Math.max(100, Math.round(value / 1000));
    expect(bought).toMatchObject({ status: 'filled', averageFillPrice: price, filledQuantity: 10 });
    expect(account.cash).toBe(START_MONEY - value - fee);
    const view = viewAccount(account, NOON);
    expect(view.portfolio.totalValue.minor).toBe(START_MONEY - fee);
    expect(view.portfolio.positions).toMatchObject([{ symbol: 'KO', quantity: 10, unrealisedGain: { minor: -fee } }]);

    const later = NOON + 5 * HOUR;
    const sold = place(settle(account, later), { side: 'sell', quantity: 10 }, later).account;
    expect(sold.holdings).toEqual({});
    const back = Math.round(priceAt('KO', later) * 1000);
    expect(sold.cash).toBe(account.cash + back - Math.max(100, Math.round(back / 1000)));
    expect(viewAccount(sold, later).activity.filter((l) => l.book === 'securities').map((l) => l.quantity)).toEqual([-10, 10]);
  });

  it('buys for an amount in dollars', () => {
    const { account, order: done } = place(openAccount(NOON), { quantity: undefined, notional: 500 });
    expect(done.filledValue.amount).toBeLessThanOrEqual(500);
    expect(done.filledValue.amount).toBeGreaterThan(499);
    expect(account.holdings.KO.quantity).toBe(done.quantity);
  });

  it('refuses what cannot be done, and says why', () => {
    const a = openAccount(NOON);
    const why = (o: Partial<OrderInput>, account = a) => checkOrder(account, order(o), NOON).problems;
    expect(why({ quantity: 0 })).toEqual({ quantity: 'Enter a number of shares above zero.' });
    expect(why({ quantity: 1.23456 }).quantity).toContain('4 decimals');
    expect(why({ quantity: 200 }).quantity).toContain('$10,000.00 of practice money left');
    expect(why({ side: 'sell' }).quantity).toBe('You have no shares of this one to sell.');
    expect(why({ type: 'limit' }).limitPrice).toBe('Enter the limit price.');
    expect(why({ type: 'stop', stopPrice: 1 }).stopPrice).toContain('Stay within 50%');
    expect(why({ symbol: 'NOPE' }).order).toBeTruthy();
    expect(why({ side: 'sell', quantity: 3 }, place(a, { quantity: 2 }).account).quantity).toBe('You can sell 2 at most.');
    expect(placeOrder(a, order({ quantity: 200 }), NOON)).toBeNull();
  });

  it('keeps a limit order open, holds the money back, and buys once the price is there', () => {
    const now = priceAt('AAPL', NOON);
    const limitPrice = Math.round(now * 0.985 * 100) / 100;
    const { account, order: open } = place(openAccount(NOON), { symbol: 'AAPL', type: 'limit', limitPrice, quantity: 5 });
    expect(open.status).toBe('accepted');
    const view = viewAccount(account, NOON).portfolio;
    expect(view.buyingPower.minor).toBe(START_MONEY - Math.round(limitPrice * 500) - 100);
    expect(view.cash[0].balance.minor).toBe(START_MONEY);

    const end = NOON + 40 * 24 * HOUR;
    const hit = firstPrice('AAPL', NOON, end, (p) => p <= limitPrice)!;
    expect(settle(account, hit.at - 1).orders[0].status).toBe('accepted');
    // The same, whether someone looked every hour or came back after weeks.
    const away = settle(account, end);
    let watched = account;
    for (let t = NOON; t < hit.at + HOUR; t += HOUR) watched = settle(watched, t);
    for (const done of [away, watched]) expect(done.orders[0]).toMatchObject({ status: 'filled', price: hit.price, closedAt: hit.at });
    expect(away.cash).toBe(watched.cash);
  });

  it('sells with a stop when the price drops', () => {
    const bought = place(openAccount(NOON), { symbol: 'TSLA', quantity: 5 }).account;
    const stopPrice = Math.round(priceAt('TSLA', NOON) * 0.98 * 100) / 100;
    const waiting = place(bought, { symbol: 'TSLA', side: 'sell', type: 'stop', stopPrice, quantity: 5 }).account;
    expect(checkOrder(waiting, order({ symbol: 'TSLA', side: 'sell', quantity: 1 }), NOON).problems.quantity).toBe('You have no shares of this one to sell.');
    const end = NOON + 60 * 24 * HOUR;
    const hit = firstPrice('TSLA', NOON, end, (p) => p <= stopPrice)!;
    const done = settle(waiting, end);
    expect(done.orders.at(-1)).toMatchObject({ status: 'filled', price: hit.price });
    expect(done.holdings).toEqual({});
  });

  it('ends an order for today at the end of the day', () => {
    const limitPrice = Math.round(priceAt('KO', NOON) * 0.6 * 100) / 100;
    const { account } = place(openAccount(NOON), { type: 'limit', limitPrice, timeInForce: 'day' });
    expect(settle(account, endOfDay(tradingDay(NOON)) - 1).orders[0].status).toBe('accepted');
    const next = settle(account, NOON + 24 * HOUR);
    expect(next.orders[0]).toMatchObject({ status: 'expired', closedAt: endOfDay(tradingDay(NOON)) });
    expect(viewAccount(next).portfolio.buyingPower.minor).toBe(START_MONEY);
  });

  it('cancels an order and gives the money free again', () => {
    const { account, order: open } = place(openAccount(NOON), { type: 'limit', limitPrice: Math.round(priceAt('KO', NOON) * 80) / 100 });
    const after = cancelOrder(account, open.id, NOON + 1);
    expect(after.orders[0].status).toBe('cancelled');
    expect(viewAccount(after, NOON + 1).portfolio.buyingPower.minor).toBe(START_MONEY);
    expect(account.orders[0].status).toBe('accepted');
  });

  it('adds and takes out practice money, within limits', () => {
    const a = openAccount(NOON);
    expect(moveMoney(a, 5_000_00, NOON)).toMatchObject({ account: { cash: 15_000_00 } });
    expect(moveMoney(a, 95_000_00, NOON)).toHaveProperty('problem');
    expect(moveMoney(a, -4_000_00, NOON)).toMatchObject({ account: { cash: 6_000_00, added: START_MONEY } });
    expect(moveMoney(a, -10_000_01, NOON)).toHaveProperty('problem');
  });

  it('reads back what it kept, and nothing else', () => {
    const { account } = place(openAccount(NOON), {});
    expect(readAccount(JSON.stringify(account))).toEqual(account);
    for (const text of [null, '', '{', '{"version":2}', '[]', '"x"']) expect(readAccount(text)).toBeNull();
  });
});
