import { createHmac, timingSafeEqual } from 'node:crypto';
import { loadGeoConfig } from '@arabicdiraco/geo-guard';
import { getCompany } from '../company';
import { inTurn } from '../inTurn';
import { change, knownOrders, packagesOn, spentSince, withOrder, type PurchaseRow } from './book';
import { PER_MB, whatItCounts } from './counter';
import { pace } from './pace';
import { neverAsked, noAnswer, NotAsked, NotReady, reason, Refused, Unclear } from './refused';
import { ACCOUNTS, saveSupplier, setting, settingsOf, type DataUnit } from './settings';
import type { Get, NewEsim, Purchase, Supplier, SupplierLine, SupplierPlan } from './types';

/**
 * Zetexa, after its own documents: https://zetexa.com/en/docs/api-reference and https://zetexa.com/openapi.json. docs/telecom.md has the setup.
 * ZETEXA_ACCESS_TOKEN, ZETEXA_EMAIL, ZETEXA_PASSWORD, ZETEXA_API_URL and ZETEXA_WEBHOOK_SECRET, on the server or in Admin.
 *
 * What makes it different from others:
 * - It can say no with status 200, so `success` counts and not the status.
 * - An order has no key that makes it safe to repeat. When an answer gets lost, the orders and the wallet say whether it was bought.
 * - A plan starts at the first use of data, and only its signed reports say when it started and ends.
 * - It can't switch a travel eSIM off when we ask.
 */
const { test: TEST, live: LIVE } = ACCOUNTS.zetexa;
const READ_MS = 15_000;
const WRITE_MS = 60_000;
/** It takes 30 calls a minute, unless you agreed on more with Zetexa. Two stay unused, because its minute can start at another moment than ours. */
const PER_MINUTE = Math.max(10, Number(process.env.ZETEXA_CALLS_PER_MINUTE) || 30);
const turn = pace(PER_MINUTE - 2, Math.round(PER_MINUTE * 0.6));
/** Longer than an order that got no answer can still be on its way. */
const SETTLED_MS = 2 * 60_000;
const CANT_BLOCK = 'Zetexa can’t switch off a travel eSIM from here, so it works until its plan ends. Have it blocked in Zetexa’s partner portal, or write to support@zetexa.com.';

interface Answer { success?: boolean; message?: string; errors?: { field?: string; message?: string }[]; data?: unknown }
interface Sim { iccid?: string; lpa_server?: string }
interface Order extends Answer { order_id?: string; total?: unknown; sims?: Sim[] }
interface Details extends Answer {
  data?: { order?: { order_status?: string }; packages?: { simsdata?: (Sim & { order_package_id?: string; package_id?: string })[] }[] };
}
interface Listed { order_id: string; created_on?: string }
interface Pack {
  package_id: string; package_name: string; data?: string; data_in_mb?: unknown; validity?: unknown; price?: unknown; status?: boolean; package_category?: number;
  fup_policy?: string | null; network?: string | null; countries?: { countryname?: string; countryiso2?: string }[];
}
interface Report {
  iccid?: string;
  sim_details?: { iccid?: string; order_id?: string; package_id?: string; activation_date?: string; expiry_date?: string; threshold_percentage?: unknown };
}

const wait = (seconds: number) => new Promise((r) => setTimeout(r, seconds * 1000));
/** Amounts come as a number, as text, or with a sign in front: 5, "5.00" and "$ 5.00". */
export function centsOf(value: unknown): number | null {
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.replace(/[^\d.-]/g, '') : '';
  return text && Number.isFinite(Number(text)) ? Math.round(Number(text) * 100) : null;
}
const numberOf = (value: unknown): number | null => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
/** Its times have no time zone. */
const timeOf = (value?: string): number => Date.parse(value && !/(z|[+-]\d\d:?\d\d)$/i.test(value) ? `${value}Z` : (value ?? ''));
const isIccid = (value: unknown): value is string => typeof value === 'string' && /^\d{18,22}$/.test(value);

/** HMAC-SHA256 of the body as it came, as "sha256=" and hex. */
export function signedByZetexa(body: string, headers: Headers, secret = ''): boolean {
  if (!secret) return false;
  const good = Buffer.from(`sha256=${createHmac('sha256', secret).update(body).digest('hex')}`);
  const given = Buffer.from((headers.get('x-zetexa-signature') ?? '').trim());
  return good.length === given.length && timingSafeEqual(good, given);
}

export function zetexaSupplier(get: Get = setting): Supplier {
  const base = get('ZETEXA_API_URL').replace(/\/+$/, '') || TEST;
  const accessToken = get('ZETEXA_ACCESS_TOKEN');
  const email = get('ZETEXA_EMAIL');
  const password = get('ZETEXA_PASSWORD');
  if (!accessToken || !email || !password) throw new Error('Fill in Zetexa’s access token, email and password, or set ZETEXA_ACCESS_TOKEN, ZETEXA_EMAIL and ZETEXA_PASSWORD on the server.');
  if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(base)) throw new Error('ZETEXA_API_URL must start with https://.');
  const live = base === LIVE;

  const words = (a: Answer | null) => [a?.message, ...(a?.errors ?? []).map((e) => [e.field, e.message].filter(Boolean).join(': '))].filter(Boolean).join('. ').slice(0, 300);
  const send = async (path: string, method: string, body: unknown, session: string, ms: number): Promise<Response> => {
    await turn();
    return fetch(`${base}${path}`, {
      method,
      headers: { accept: 'application/json', accesstoken: accessToken, ...(session && { authorization: `Bearer ${session}` }), ...(method === 'POST' && { 'content-type': 'application/json' }) },
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(ms)
    });
  };

  let token: { value: string; until: number } | null = null;
  let signingIn: Promise<string> | null = null;
  /** The session is good for ten days. */
  async function signIn(): Promise<string> {
    if (token && token.until > Date.now()) return token.value;
    signingIn ??= (async () => {
      const res = await send('/v1/Create-Token', 'POST', { email, password }, '', READ_MS);
      const answer = (await res.json().catch(() => null)) as (Answer & { session_token?: string }) | null;
      if (!res.ok || answer?.success === false || !answer?.session_token) {
        throw new Refused(res.ok ? 401 : res.status, res.status >= 500 ? 'Signing in to Zetexa failed' : `Zetexa doesn’t accept this access token, email and password. ${words(answer)}`.trim());
      }
      token = { value: answer.session_token, until: Date.now() + 9 * 86_400_000 };
      return token.value;
    })().finally(() => (signingIn = null));
    return signingIn;
  }

  /** Reading may be repeated. Anything else goes out once, and the caller finds out what became of it. */
  async function call<T extends Answer>(what: 'read' | 'write', method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    let newToken = false;
    for (let attempt = 0; ; attempt++) {
      const session = await signIn().catch((err) => { throw new NotAsked(err); });
      let res: Response;
      try {
        res = await send(path, method, body, session, what === 'write' ? WRITE_MS : READ_MS);
      } catch (err) {
        if (what === 'write' || attempt >= 1) throw err;
        await wait(1);
        continue;
      }
      if (res.status === 401 && !newToken) {
        newToken = true;
        if (token?.value === session) token = null;
        continue;
      }
      if (res.status === 429 && attempt < 3) { await wait(Math.min(60, Number(res.headers.get('retry-after')) || 5 * 2 ** attempt)); continue; }
      if (res.status >= 500 && what === 'read' && attempt < 1) { await wait(1); continue; }
      const answer = (await res.json().catch(() => null)) as T | null;
      if (!res.ok) throw new Refused(res.status, words(answer));
      if (!answer) throw new SyntaxError('Zetexa’s answer can’t be read.');
      // A search that finds nothing is no success either, but it does come with a list.
      if (answer.success === false && !(what === 'read' && Array.isArray(answer.data) && !answer.data.length)) throw new Refused(400, words(answer));
      return answer;
    }
  }
  const read = <T extends Answer>(method: 'GET' | 'POST', path: string, body?: unknown) => call<T>('read', method, path, body);

  let currency = 'USD';
  const balance = async () => {
    const cents = centsOf((await read<Answer & { balance?: unknown }>('POST', '/v1/Reseller-Balance')).balance);
    if (cents === null) throw new Error('Zetexa doesn’t say what is in the wallet.');
    return { cents, currency };
  };

  // ─── Buying, one thing at a time, or the wallet says nothing about which one it was ───

  const oneAtATime = inTurn();

  /** Whether something was paid for that none of our other purchases explains. */
  async function walletSays(p: Purchase): Promise<'paid' | 'not' | 'unsure'> {
    const others = await spentSince('zetexa', p.askedAt, p.key);
    if (p.beforeCents === null || others === null) return 'unsure';
    const gone = p.beforeCents - others - (await balance()).cents;
    if (Math.abs(gone) <= 1) return 'not';
    // Tax can come on top.
    if (gone > 0 && (p.costCents === null || Math.abs(gone - p.costCents) <= Math.max(2, p.costCents * 0.2))) return 'paid';
    return 'unsure';
  }

  const details = (orderId: string) => read<Details>('POST', '/v2/Order-Details', { order_id: orderId });
  /** Orders from around that time that we have no purchase for. */
  async function strangers(since: string): Promise<{ list: Listed[]; known: Set<string> }> {
    const page = (n: number) => read<Answer & { total_pages?: number; data?: Listed[] }>('GET', `/v1/Orders-List?page=${n}&page_size=50`);
    const first = await page(1);
    // Its documents don't say whether the newest come first.
    const last = (first.total_pages ?? 1) > 1 ? await page(first.total_pages!) : null;
    const known = await knownOrders('zetexa');
    const from = Date.parse(since) - 36 * 3_600_000;
    const list = [...(first.data ?? []), ...(last?.data ?? [])].filter((o) => !known.has(o.order_id) && !(timeOf(o.created_on) < from));
    return { list: list.slice(0, 10), known };
  }

  /** The order that an earlier try made, or null when it certainly made none. */
  async function lookFor(p: Purchase, code: string): Promise<string | null> {
    // The wallet is written down before the order goes out, so there was no order.
    if (p.beforeCents === null) return null;
    try {
      const { list, known } = await strangers(p.askedAt);
      const same: string[] = [];
      for (const o of list) {
        const d = await details(o.order_id);
        if (JSON.stringify(d).includes(p.key)) return o.order_id;
        if (d.data?.packages?.some((x) => x.simsdata?.some((s) => s.package_id === code))) same.push(o.order_id);
      }
      // When other orders do carry our number, one without it isn't ours.
      const sample = same.length ? [...known].at(-1) : undefined;
      const row = sample ? (await withOrder('zetexa', sample))[0] : undefined;
      if (row && JSON.stringify(await details(sample!)).includes(row.key)) same.length = 0;
      const wallet = await walletSays(p);
      // The test account never takes anything from the wallet.
      if (same.length === 1 && (wallet === 'paid' || !live)) return same[0];
      if (!same.length && wallet === 'not' && Date.now() - Date.parse(p.askedAt) > SETTLED_MS) return null;
    } catch (err) {
      throw new Unclear(`Zetexa didn’t say whether it was bought: ${reason(err)}`);
    }
    throw new Unclear('No answer came, and it isn’t clear whether it was bought. Look under Orders at Zetexa.');
  }

  /** What Zetexa wants to know about whoever buys. That is us: it hears nothing about the customer. */
  async function buyer(p: Purchase) {
    const us = await getCompany();
    return {
      country: loadGeoConfig().primaryCountry, first_name: us.name || 'Telebey', last_name: p.key.split(':')[0], address: us.address || 'telebey.com', email: us.email || email,
      reseller_orderid_name: 'telebey_order', reseller_orderid: p.key
    };
  }

  /** Reads the wallet before, and refuses when there isn't enough in it. */
  async function openWallet(p: Purchase): Promise<Purchase> {
    const { cents } = await balance();
    if (live && p.costCents !== null && cents < p.costCents) throw new Refused(402, `There is ${(cents / 100).toFixed(2)} ${currency} in the wallet at Zetexa and this costs ${(p.costCents / 100).toFixed(2)}. Add money there`);
    await p.keep({ beforeCents: cents });
    return { ...p, beforeCents: cents };
  }

  async function order(p: Purchase, code: string): Promise<{ id: string; sim?: Sim }> {
    const now = await openWallet(p);
    try {
      const made = await call<Order>('write', 'POST', '/v2/Create-Order', { package_id: code, quantity: 1, ...(await buyer(p)) });
      if (!made.order_id) throw new SyntaxError('Zetexa gave no order number.');
      await p.keep({ orderRef: made.order_id, costCents: centsOf(made.total) ?? undefined });
      return { id: made.order_id, sim: made.sims?.[0] };
    } catch (err) {
      if (neverAsked(err) || !noAnswer(err)) throw err;
      const id = await lookFor(now, code);
      if (!id) throw err;
      await p.keep({ orderRef: id });
      return { id };
    }
  }

  async function newEsim(code: string, p: Purchase): Promise<NewEsim> {
    const earlier = p.orderRef || (p.again ? await lookFor(p, code) : null);
    if (earlier && !p.orderRef) await p.keep({ orderRef: earlier });
    let { id, sim } = earlier ? { id: earlier, sim: undefined } : await order(p, code);
    const whole = (s?: Sim) => isIccid(s?.iccid) && /^LPA:1\$[^$\s]+\$\S+$/i.test(s?.lpa_server ?? '');
    // It is ours now, so nothing that goes wrong from here on may have it bought again.
    if (!whole(sim)) sim = (await read<Answer & { qr_codes?: Sim[] }>('GET', `/v1/get-qrcode-details?${new URLSearchParams({ order_id: id })}`).catch(() => null))?.qr_codes?.[0];
    if (!whole(sim)) throw new NotReady(`Zetexa is still making the eSIM of its order ${id}.`);
    return { iccid: sim!.iccid!, activationCode: sim!.lpa_server! };
  }

  async function topUp(iccid: string, code: string, p: Purchase): Promise<void> {
    if (p.again && p.beforeCents !== null) {
      const wallet = await walletSays(p).catch((err) => { throw new Unclear(`Zetexa didn’t say whether it was added: ${reason(err)}`); });
      if (wallet === 'paid') return;
      if (wallet === 'unsure') throw new Unclear('No answer came, and it isn’t clear whether this package was added. Look at this eSIM at Zetexa.');
    }
    const now = await openWallet(p);
    try {
      const made = await call<Order>('write', 'POST', '/v1/Topup-Plan', { iccid, package_id: code });
      if (made.order_id) await p.keep({ orderRef: made.order_id });
    } catch (err) {
      if (neverAsked(err) || !noAnswer(err)) throw err;
      const wallet = await walletSays(now).catch(() => 'unsure');
      if (wallet === 'paid') return;
      if (wallet === 'not' && err instanceof Refused) throw err;
      throw new Unclear(`Zetexa didn’t say whether it was added: ${reason(err)}`);
    }
  }

  // ─── What it says about a line ───

  /** What the counter means, as far as we know. Admin can fill it in, and otherwise it shows by itself. */
  async function understand(counter: number | null, unused: boolean, packs: PurchaseRow[]): Promise<{ unit?: DataUnit; countsLeft?: boolean }> {
    const { unit, countsLeft } = settingsOf('zetexa');
    const size = packs.length === 1 ? packs[0].dataMb : null;
    if (unit || counter === null || !size || size < 0) return { unit, countsLeft };
    const justNow = !!packs[0].used90At && Date.now() - Date.parse(packs[0].used90At) < 10 * 60_000;
    const found = { countsLeft, ...whatItCounts(counter, size, unused ? 'nothing' : justNow ? 'most' : 'unknown', countsLeft) };
    if (found.unit || found.countsLeft !== countsLeft) await saveSupplier('zetexa', { settings: { ...found, unitLearned: true } });
    return found;
  }

  async function line(iccid: string): Promise<SupplierLine> {
    const { usage } = await read<Answer & { usage?: { iccid?: string; sim_status?: string; data?: unknown } }>('POST', '/v2/ESim-Usage', { iccid });
    if (!usage) throw new Error('Zetexa doesn’t know this SIM number.');
    const packs = await packagesOn(iccid);
    const now = new Date().toISOString();
    const state = String(usage.sim_status ?? '').toUpperCase().replace(/[\s-]+/g, '_');
    const unused = state === 'UNUSED';
    const counter = numberOf(usage.data);
    const { unit, countsLeft } = await understand(counter, unused, packs);
    const running = packs.filter((p) => !p.endsAt || p.endsAt > now);
    const size = running.length && running.every((p) => p.dataMb !== null && p.dataMb > 0) ? running.reduce((n, p) => n + p.dataMb!, 0) : null;

    const said: SupplierLine = { iccid, measuredAt: now };
    if (unit && counter !== null) {
      const mb = counter / PER_MB[unit];
      if (!countsLeft) said.monthMb = mb;
      else if (size !== null) said.monthMb = Math.max(0, size - mb);
    } else {
      // Its report about 90% is all we know for sure then.
      const nearly = running.length === 1 ? running[0] : undefined;
      if (nearly?.used90At && nearly.dataMb && nearly.dataMb > 0) said.usedMb = nearly.dataMb * 0.9;
    }
    // Data that is switched off on the phone isn't blocked. And the plan only starts at the first use.
    const used = (countsLeft === false && !unused && (counter ?? 0) > 0) || (said.monthMb ?? 0) > 0;
    const started = packs.some((p) => p.startsAt) || used;
    if (unused || state === 'BPP_INSTALLATION') said.status = 'pending';
    else if (state === 'ENABLE' || state === 'DISABLE') said.status = started ? 'active' : 'pending';
    // A package that hasn't started yet has no end, and then Telebey's own date is the best there is.
    if (packs.length && packs.every((p) => p.endsAt)) said.expiresAt = packs.map((p) => p.endsAt!).sort().at(-1);
    return said;
  }

  /** Writes down when a package started, ends, and is almost used up. The same report twice changes nothing. */
  async function hear(d: NonNullable<Report['sim_details']>): Promise<void> {
    const rows = (await packagesOn(d.iccid!)).filter((p) => p.code === d.package_id);
    // A top-up can have an order number we haven't heard of yet.
    const row = rows.find((p) => p.orderRef && p.orderRef === d.order_id) ?? rows.find((p) => !p.orderRef && !p.startsAt) ?? rows.find((p) => !p.startsAt);
    if (!row) return;
    const percent = numberOf(d.threshold_percentage) ?? 0;
    const [start, end] = [timeOf(d.activation_date), timeOf(d.expiry_date)];
    // The first report comes when the package starts, so it shows in which time zone Zetexa counts.
    const off = percent < 90 ? Math.round((start - Date.now()) / 900_000) * 900_000 : 0;
    const zone = Math.abs(off) <= 14 * 3_600_000 ? off : 0;
    const at = (time: number) => (Number.isFinite(time) ? new Date(time - (zone || 0)).toISOString() : undefined);
    await change(row.key, {
      orderRef: row.orderRef || d.order_id,
      ...(!row.startsAt && { startsAt: at(start) }),
      ...(!row.endsAt && end > start && { endsAt: at(end) }),
      ...(percent >= 90 && !row.used90At && { used90At: new Date().toISOString() })
    });
  }

  // Data only: 1.
  const inCountry = (code: string) => `filterby=Country&country_code=${encodeURIComponent(code)}&plan_name=1`;
  const inRegion = (name: string) => `filterby=Region&region_name=${encodeURIComponent(name)}&plan_name=1`;

  return {
    name: live ? 'Zetexa' : 'Zetexa (test account)',
    test: !live,
    switchesOnItself: true,
    cantBlock: CANT_BLOCK,
    webhookKey: 'ZETEXA_WEBHOOK_SECRET',
    check: balance,
    line,
    balance,

    // It goes on by itself when the customer uses it for the first time.
    activate: async () => 'pending',

    setBlocked: async (iccid, blocked) => {
      if (!blocked) return;
      const packs = await packagesOn(iccid);
      const over = packs.length > 0 && packs.every((p) => p.endsAt && Date.parse(p.endsAt) < Date.now());
      if (!over) throw new Error(CANT_BLOCK);
    },

    newEsim: (code, p) => oneAtATime(() => newEsim(code, p)),
    addPackage: (iccid, code, p) => oneAtATime(() => topUp(iccid, code, p)),

    fits: async (iccid, countries, regions) => {
      const lists = await Promise.all([inCountry(countries[0] ?? loadGeoConfig().primaryCountry), ...regions.map(inRegion)]
        .map((where) => read<Answer & { data?: Pack[] }>('GET', `/v4/Packages-List?${where}&iccid=${encodeURIComponent(iccid)}`)));
      return new Set(lists.flatMap((l) => l.data ?? []).map((p) => p.package_id));
    },

    refund: async (iccid) => {
      const [row] = await packagesOn(iccid);
      if (!row?.orderRef) throw new Error('This eSIM wasn’t bought by the server, so pay it back at Zetexa by hand.');
      const { data } = await details(row.orderRef);
      if (/refund/i.test(data?.order?.order_status ?? '')) return;
      const pack = data?.packages?.flatMap((p) => p.simsdata ?? []).find((s) => s.iccid === iccid);
      if (!pack?.order_package_id) throw new Error('Zetexa doesn’t say which package this is, so pay it back there by hand.');
      await call('write', 'POST', '/v1/Plan-Refund', { order_package_id: pack.order_package_id, iccid, refund_comment: `Order ${row.key.split(':')[0]} was cancelled` });
    },

    plans: async (countries) => {
      const regions = (await read<Answer & { data?: { name?: string }[] }>('GET', '/v2/Regions-List')).data ?? [];
      const found = new Map<string, SupplierPlan>();
      const lists = [...regions.flatMap((r) => (r.name ? { region: r.name, country: '', query: inRegion(r.name) } : [])), ...countries.map((c) => ({ region: '', country: c, query: inCountry(c) }))];
      for (const { region, country, query } of lists) {
        const { data, currency_code } = await read<Answer & { currency_code?: string; data?: Pack[] }>('GET', `/v3/Packages-List?${query}`);
        if (currency_code) currency = currency_code;
        for (const p of data ?? []) {
          const mb = /unlimited/i.test(p.data ?? '') ? -1 : numberOf(p.data_in_mb);
          const days = numberOf(p.validity);
          if (!p.package_id || p.status === false || (p.package_category ?? 1) !== 1 || !mb || !days) continue;
          const cents = centsOf(p.price);
          const works = [...new Set((p.countries ?? []).map((c) => (c.countryiso2 ?? '').toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)))];
          if (!works.length && country) works.push(country);
          found.set(p.package_id, {
            code: p.package_id, name: p.package_name, dataMb: mb, days, countries: works, region: region || found.get(p.package_id)?.region,
            networks: works.length === 1 && p.network ? p.network.split(/[,;/]/).map((n) => n.trim()).filter(Boolean) : undefined,
            cost: cents === null ? undefined : { cents, currency }, note: p.fup_policy ?? undefined
          });
        }
      }
      return [...found.values()];
    },

    readWebhook: (body, headers) => {
      if (![get('ZETEXA_WEBHOOK_SECRET'), get('SUPPLIER_WEBHOOK_SECRET')].some((secret) => signedByZetexa(body, headers, secret))) return null;
      const report = JSON.parse(body) as Report;
      return {
        changed: async () => {
          const iccid = report.sim_details?.iccid ?? report.iccid;
          if (!isIccid(iccid)) return [];
          if (report.sim_details) await hear(report.sim_details);
          return [iccid];
        }
      };
    }
  };
}
