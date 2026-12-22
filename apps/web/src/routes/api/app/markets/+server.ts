import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { INDEX_FUNDS } from '$lib/markets/catalog';
import { appHeaders } from '$lib/server/appFeed';
import { appAsset, nobody } from '$lib/server/appMarkets';
import { getTopCoins } from '$lib/server/markets/crypto';
import { coinRow, stockRow } from '$lib/server/markets/rows';
import { getCatalogQuotes, getStockQuotes, stocksAvailable } from '$lib/server/markets/stocks';

export const GET: RequestHandler = async () => {
  const [indices, stocks, coins] = await Promise.all([
    stocksAvailable() ? getStockQuotes(INDEX_FUNDS.map((f) => f.symbol)).catch(() => []) : [],
    stocksAvailable() ? getCatalogQuotes().catch(() => []) : [],
    getTopCoins().catch(() => [])
  ]);
  return json(
    {
      asOf: stocks[0]?.asOf ?? null,
      indices: indices.map((q) => appAsset(stockRow(q, nobody), INDEX_FUNDS.find((f) => f.symbol === q.symbol)?.name)),
      stocks: stocks.map((q) => appAsset(stockRow(q, nobody))),
      coins: coins.map((c) => appAsset(coinRow(c, nobody)))
    },
    { headers: appHeaders }
  );
};
