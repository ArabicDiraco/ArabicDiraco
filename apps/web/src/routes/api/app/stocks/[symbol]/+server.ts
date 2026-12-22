import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { catalogEntry } from '$lib/markets/catalog';
import { STOCK_RANGES, STOCK_SYMBOL, type StockRange } from '$lib/markets/types';
import { appHeaders } from '$lib/server/appFeed';
import { appStockPage } from '$lib/server/appMarkets';
import { getStockChart, getStockProfile, getStockQuote, getStockYearSpan, stocksAvailable } from '$lib/server/markets/stocks';

export const GET: RequestHandler = async ({ params, url }) => {
  const symbol = params.symbol.toUpperCase();
  const missing = () => json({ error: 'This stock does not exist.' }, { status: 404 });
  const down = () => json({ error: 'Stock data is not available right now.' }, { status: 503 });
  if (!STOCK_SYMBOL.test(symbol)) return missing();
  if (!stocksAvailable()) return down();

  const asked = url.searchParams.get('range') as StockRange;
  const range: StockRange = STOCK_RANGES.includes(asked) ? asked : '3M';
  const [quote, profile, chart, year] = await Promise.allSettled([getStockQuote(symbol), getStockProfile(symbol), getStockChart(symbol, range), getStockYearSpan(symbol)]);
  const q = quote.status === 'fulfilled' ? quote.value : null;
  const p = profile.status === 'fulfilled' ? profile.value : null;
  if (!q && !p) return quote.status === 'rejected' && profile.status === 'rejected' ? down() : missing();

  const name = p?.name ?? catalogEntry(symbol)?.name ?? symbol;
  const points = chart.status === 'fulfilled' ? chart.value : [];
  // Without a chart (the provider limits how often we ask) the answer isn't kept, so the next try can have it.
  return json(appStockPage(symbol, name, q, p, range, STOCK_RANGES, points, year.status === 'fulfilled' ? year.value : null), { headers: points.length ? appHeaders : { 'cache-control': 'no-store' } });
};
