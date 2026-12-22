import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { COIN_ID, CRYPTO_RANGES, type CryptoRange } from '$lib/markets/types';
import { appHeaders } from '$lib/server/appFeed';
import { appCoinPage } from '$lib/server/appMarkets';
import { getCoin, getCoinChart } from '$lib/server/markets/crypto';

export const GET: RequestHandler = async ({ params, url }) => {
  const id = params.id.toLowerCase();
  const missing = () => json({ error: 'This coin does not exist.' }, { status: 404 });
  if (!COIN_ID.test(id)) return missing();
  const asked = url.searchParams.get('range') as CryptoRange;
  const range: CryptoRange = CRYPTO_RANGES.includes(asked) ? asked : '7D';
  const [coin, chart] = await Promise.allSettled([getCoin(id), getCoinChart(id, range)]);
  if (coin.status === 'rejected') return json({ error: 'Crypto data is not available right now.' }, { status: 503 });
  if (!coin.value) return missing();
  let points = chart.status === 'fulfilled' ? chart.value : [];
  // The provider limits how often charts can be asked for; the list already has the last 7 days, one price every 4 hours.
  if (!points.length && range === '7D') {
    const { sparkline } = coin.value;
    points = sparkline.map((price, i) => ({ t: Date.now() - (sparkline.length - 1 - i) * 4 * 3_600_000, price }));
  }
  return json(appCoinPage(coin.value, range, CRYPTO_RANGES, points), { headers: points.length ? appHeaders : { 'cache-control': 'no-store' } });
};
