import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { INDEX_FUNDS } from '$lib/markets/catalog';
import type { AssetRow } from '$lib/markets/types';
import { appHeaders } from '$lib/server/appFeed';
import { getTopCoins } from '$lib/server/markets/crypto';
import { coinRow, stockRow } from '$lib/server/markets/rows';
import { getCatalogQuotes, getStockQuotes, stocksAvailable } from '$lib/server/markets/stocks';

const nobody = new Set<string>();

function appAsset(r: AssetRow, name = r.name) {
  return {
    id: `${r.kind}:${r.id}`,
    ticker: r.ticker,
    name,
    image: r.image,
    price: r.price,
    change: r.changePercent,
    spark: r.sparkline ?? [],
    path: r.href
  };
}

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
      coins: coins.slice(0, 30).map((c) => appAsset(coinRow(c, nobody)))
    },
    { headers: appHeaders }
  );
};
