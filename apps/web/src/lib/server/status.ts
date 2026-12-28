import { listProperties } from './homenetStore';
import { inboxAvailable } from './inbox';
import { practiceInstruments } from './invest/practice';
import { canLogIn } from './loginWays';
import { cached } from './markets/cache';
import { getTopCoins } from './markets/crypto';
import { getRates } from './markets/currencies';
import { getCatalogQuotes, stocksAvailable } from './markets/stocks';
import { getFeedNews } from './news/rss';

/** What works on this website at this moment, for the help page and `/api/health`. */
export interface StatusPart {
  name: string;
  /** `off`: not there yet, which is not a fault. */
  state: 'ok' | 'down' | 'off';
  note?: string;
}

export interface SiteStatus {
  at: string;
  /** False when a part that should work doesn't. */
  ok: boolean;
  parts: StatusPart[];
}

const LIMIT_MS = 5_000;

/** `test` gives whether it works; an error or no answer in time counts as no. */
async function check(name: string, test: () => boolean | Promise<boolean>, note?: string): Promise<StatusPart> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<false>((resolve) => (timer = setTimeout(() => resolve(false), LIMIT_MS)));
  const works = await Promise.race([Promise.resolve().then(test), late]).catch(() => false);
  clearTimeout(timer);
  return { name, state: works ? 'ok' : 'down', ...(note && { note }) };
}

const off = (name: string, note: string): StatusPart => ({ name, state: 'off', note });

export function siteStatus(locals: App.Locals): Promise<SiteStatus> {
  return cached(
    'status',
    60_000,
    async () => {
      const parts = await Promise.all([
        check('News', async () => (await getFeedNews()).length > 0),
        check('Coin prices', async () => (await getTopCoins()).length > 0),
        check('Currencies and gold', async () => (await getRates()).perDollar.AED > 0),
        stocksAvailable()
          ? check('Stock prices', async () => (await getCatalogQuotes()).length > 0)
          : off('Stock prices', 'Not there yet. Practice investing uses made-up prices.'),
        check('Practice investing', async () => (await practiceInstruments(locals.arabicdiraco)).length > 0),
        check('HomeNet', async () => Array.isArray(await listProperties({ status: 'active' }))),
        check('Messages to us', inboxAvailable),
        canLogIn() ? check('Logging in', () => true) : off('Logging in', 'Not there yet. You don’t need it: what you save stays in your browser.'),
        off('Diraco Pay', 'Not open yet.')
      ]);
      return { at: new Date().toISOString(), ok: parts.every((p) => p.state !== 'down'), parts };
    },
    0
  );
}
