import type { BrokerageInstrument } from '@arabicdiraco/sdk';
import type { AssetRow } from './types';

/** A company or fund of the practice market, with its made-up price, for a list of prices. */
export const practiceRow = (i: BrokerageInstrument, watched: Set<string>): AssetRow => ({
  kind: 'stock',
  id: i.symbol,
  ticker: i.symbol,
  name: i.name,
  image: null,
  price: i.quote?.price ?? null,
  changePercent: i.quote?.changePercent ?? null,
  sector: i.sector ?? null,
  practice: true,
  halted: i.status === 'halted',
  label: i.kind === 'etf' ? 'Fund' : 'Stock',
  href: `/invest/${encodeURIComponent(i.symbol)}`,
  watched: watched.has(`stock:${i.symbol}`)
});
