import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { neverAsked, noAnswer, NotAsked, NotReady, reason, Refused, Unclear } from './refused';
import { ACCOUNTS, setting } from './settings';
import type { Get, Purchase, Supplier, SupplierLine, SupplierPlan } from './types';

/**
 * Firsty Connect API v3, https://developers.firsty.app. docs/telecom.md has the setup.
 * FIRSTY_CLIENT_ID, FIRSTY_CLIENT_SECRET, FIRSTY_API_URL and FIRSTY_WEBHOOK_SECRET, on the server or in Admin.
 */
const { test: TEST, live: LIVE } = ACCOUNTS.firsty;
const READ_MS = 12_000;
// Firsty may wait on the network for up to a minute. Giving up earlier hides whether it worked.
const WRITE_MS = 60_000;
const HISTORY_DAYS = 31;
/** What Firsty has to tell us about. Each one only says which line to look at again. */
const REPORTS = [
  'esim.lifecycle.activated', 'esim.lifecycle.suspended', 'esim.lifecycle.terminated', 'esim.mccswitch',
  'package.activated', 'package.usage', 'package.usage.threshold', 'package.throttled', 'package.exhausted', 'package.ended'
];
const THRESHOLDS = [50, 75, 90];

interface Esim {
  profileReference: string; esimReference: string; iccid: string; lifecycleStatus: string | null;
  activationCode?: string | null; msisdns?: { msisdn: string; primary: boolean }[];
}
interface Package {
  externalTransactionId: string | null; type: string; status: string; expiresAt: string | null;
  usage: { total: number | null; used: number; unit: string };
}
interface Plan {
  planReference: string; name: string; type: string; recurring: boolean;
  allowance: { count?: number; unlimited?: boolean; speedKbps?: number; throttle?: { speedKbps: number } };
  validity: { unit: string; count: number };
  coverage: { regionName: string; countryCodes: string[] };
}
interface Endpoint { webhookEndpointReference: string; url: string; eventTypes: string[]; active: boolean; signingSecret?: string }
interface Pages<T> { data: T[]; pagination?: { hasMore: boolean; nextCursor: string | null } }
interface Place { country: string; network: string; at: number }

const wait = (seconds: number) => new Promise((r) => setTimeout(r, seconds * 1000 * (1 + Math.random() * 0.3)));
const names = new Intl.DisplayNames('en', { type: 'region' });
const countryName = (code: string) => {
  try { return names.of(code) ?? code; } catch { return code; }
};

/** Standard Webhooks: HMAC-SHA256 of "id.timestamp.body", at most five minutes old. */
export function signedByFirsty(body: string, headers: Headers, secret = '', now = Date.now()): boolean {
  const id = headers.get('webhook-id');
  const at = headers.get('webhook-timestamp');
  const key = Buffer.from(secret.trim().replace(/^whsec_/, ''), 'base64');
  if (!id || !at || !key.length || !/^\d+$/.test(at) || Math.abs(now / 1000 - Number(at)) > 300) return false;
  const good = createHmac('sha256', key).update(`${id}.${at}.${body}`).digest();
  return (headers.get('webhook-signature') ?? '').split(' ').some((part) => {
    const [version, value = ''] = part.split(',');
    const given = Buffer.from(value, 'base64');
    return version === 'v1' && given.length === good.length && timingSafeEqual(given, good);
  });
}

const speed = (kbps: number) => (kbps >= 1000 ? `${kbps / 1000} Mbps` : `${kbps} kbps`);
/** A day is 24 hours at Firsty. A month can have 31 days, and we never promise more than there is. */
const daysOf = ({ unit, count }: Plan['validity']): number | null => (unit === 'indefinite' ? null : unit === 'day' ? count : unit === 'month' ? count * 30 : unit === 'minute' ? Math.floor(count / 1440) : 0);

export function firstySupplier(get: Get = setting): Supplier {
  const clientId = get('FIRSTY_CLIENT_ID');
  const clientSecret = get('FIRSTY_CLIENT_SECRET');
  const base = get('FIRSTY_API_URL').replace(/\/+$/, '') || TEST;
  if (!clientId || !clientSecret) throw new Error('Fill in Firsty’s client ID and secret, or set FIRSTY_CLIENT_ID and FIRSTY_CLIENT_SECRET on the server.');
  if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(base)) throw new Error('FIRSTY_API_URL must start with https://.');
  const live = base === LIVE;
  const variant = get('FIRSTY_ESIM_VARIANT') || (live ? 'travel_ota' : 'sandbox');

  let token: { value: string; until: number } | null = null;
  let signingIn: Promise<string> | null = null;
  async function signIn(): Promise<string> {
    if (token && token.until > Date.now()) return token.value;
    signingIn ??= (async () => {
      const res = await fetch(`${base}/auth/token`, {
        method: 'POST',
        body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret }),
        redirect: 'error',
        signal: AbortSignal.timeout(READ_MS)
      });
      const answer = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null;
      if (!res.ok || !answer?.access_token) {
        throw new Refused(res.status, res.status === 400 || res.status === 401 ? 'Firsty doesn’t accept this client ID and secret' : 'Signing in to Firsty failed');
      }
      token = { value: answer.access_token, until: Date.now() + Math.max(60, (answer.expires_in ?? 3600) - 300) * 1000 };
      return token.value;
    })().finally(() => (signingIn = null));
    return signingIn;
  }

  /** One request. A write carries a key, so repeating it can't run it twice. */
  async function call<T>(method: string, path: string, body?: unknown, key?: string): Promise<T> {
    const mayRepeat = method === 'GET' || !!key;
    let newToken = false;
    /** The first try that Firsty may have got, and didn't answer. */
    let lost: unknown;
    for (let attempt = 0; ; attempt++) {
      const bearer = await signIn().catch((err) => { throw lost ?? new NotAsked(err); });
      let res: Response;
      try {
        res = await fetch(`${base}${path}`, {
          method,
          headers: {
            accept: 'application/json',
            authorization: `Bearer ${bearer}`,
            ...(body ? { 'content-type': 'application/json' } : {}),
            ...(key ? { 'x-idempotency-key': key } : {})
          },
          body: body ? JSON.stringify(body) : undefined,
          redirect: 'error',
          signal: AbortSignal.timeout(key ? WRITE_MS : READ_MS)
        });
      } catch (err) {
        if (!neverAsked(err)) lost ??= err;
        if (attempt >= 1 || !mayRepeat) throw lost ?? err;
        await wait(1);
        continue;
      }
      if (res.ok) return (await res.json()) as T;
      const problem = (await res.json().catch(() => null)) as { code?: string; detail?: string; title?: string; errors?: { field: string; detail: string }[] } | null;
      if (res.status === 401 && !newToken) {
        newToken = true;
        if (token?.value === bearer) token = null;
        continue;
      }
      // Still busy with this very request, or too many requests.
      if (res.status === 423 && attempt < 6) { await wait(10); continue; }
      if (res.status === 429 && attempt < 3) { await wait(Math.min(30, Number(res.headers.get('retry-after')) || 2 ** attempt)); continue; }
      if (res.status >= 500 && method === 'GET' && attempt < 1) { await wait(1); continue; }
      const fields = (problem?.errors ?? []).map((e) => `${e.field}: ${e.detail}`).join('; ');
      throw new Refused(res.status, [problem?.detail ?? problem?.title, fields].filter(Boolean).join('. '), problem?.code);
    }
  }

  async function all<T>(path: string, query: Record<string, string>): Promise<T[]> {
    const items: T[] = [];
    let cursor: string | null = '';
    for (let page = 0; cursor !== null && page < 100; page++) {
      const answer: Pages<T> = await call('GET', `${path}?${new URLSearchParams({ limit: '100', ...query, ...(cursor ? { cursor } : {}) })}`);
      items.push(...answer.data);
      cursor = answer.pagination?.hasMore ? answer.pagination.nextCursor : null;
    }
    return items;
  }

  /**
   * An order must never be placed twice. Firsty keeps its answer to a key for two days and repeats it, also when it was no. So after a no the
   * next try gets a key of its own, and after no answer at all the same key goes again. The numbers of the order itself never change, and with
   * those it can be looked up. https://developers.firsty.app/documentation/getting-started/errors-and-retries
   */
  async function orderOnce<T>(p: Purchase, order: (key: string) => Promise<T>, find: () => Promise<T | undefined>): Promise<T> {
    const look = () => find().catch((err) => { throw new Unclear(`Firsty didn’t say whether it worked: ${reason(err)}`); });
    if (p.again) {
      const done = await look();
      if (done) return done;
    }
    try {
      return await order(p.refusals ? `${p.key}:r${p.refusals}` : p.key);
    } catch (err) {
      const no = err instanceof Refused ? err.status : 0;
      if (neverAsked(err) || !(noAnswer(err) || no === 409 || no === 423)) throw err;
      const done = await look();
      if (done) return done;
      // 423: still busy with this very order.
      if (!no || no === 423) throw new Unclear(`Firsty didn’t say whether it worked: ${reason(err)}`);
      throw err;
    }
  }

  const iccidOf = new Map<string, string>();
  async function lookUp(by: 'iccid' | 'esimReference' | 'externalProfileId', value: string): Promise<Esim | undefined> {
    const { data } = await call<{ data: { esim: Esim }[] }>('GET', `/profiles?${new URLSearchParams({ [by]: value, limit: '1' })}`);
    const esim = data[0]?.esim;
    if (esim) iccidOf.set(esim.esimReference, esim.iccid);
    return esim;
  }
  async function find(iccid: string): Promise<Esim> {
    const esim = /^\d{18,22}$/.test(iccid) ? await lookUp('iccid', iccid) : undefined;
    if (esim?.iccid !== iccid) throw new Error('Firsty doesn’t know this SIM number.');
    return esim;
  }
  const at = (e: Esim) => `/profiles/${encodeURIComponent(e.profileReference)}/esims/${encodeURIComponent(e.esimReference)}`;
  const current = async (e: Esim) => (await call<{ data: { packages: Package[] } }>('GET', `${at(e)}/packages?limit=100`)).data.packages;
  const statusOf = (e: Esim): SupplierLine['status'] =>
    e.lifecycleStatus === 'active' ? 'active'
      : e.lifecycleStatus === 'suspended' || e.lifecycleStatus === 'terminated' ? 'blocked'
        : e.lifecycleStatus === 'preactive' || !e.lifecycleStatus ? 'pending' : undefined;

  async function order(e: Esim, planReference: string, p: Purchase): Promise<void> {
    await orderOnce(
      p,
      async (key) => {
        await call('POST', `${at(e)}/packages`, { planReference, externalTransactionId: p.key }, key);
        return true;
      },
      async () => (await call<{ data: Package[] }>('GET', `${at(e)}/packages/history?limit=100`)).data.some((x) => x.externalTransactionId === p.key) || undefined
    );
  }

  // Where each line was last seen, and what it had used when its history was last read.
  const places = new Map<string, Place>();
  const readAt = new Map<string, number>();
  function seen(iccid: string, place: Place) {
    if (place.at >= (places.get(iccid)?.at ?? 0)) places.set(iccid, place);
  }
  /** Use per day and country, and the last network. Only asked for when the counter moved. */
  async function history(e: Esim): Promise<SupplierLine['days']> {
    const from = new Date(Date.now() - (HISTORY_DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
    const [days, sessions] = await Promise.all([
      call<{ data: { periodStart: string; usage: { type: string; used: number; usageCountry?: string }[] }[] }>(
        'GET', `${at(e)}/usage/history?${new URLSearchParams({ from, aggregation: 'usageCountry,day', timezone: 'UTC' })}`),
      call<{ data: { type: string; usageUpdatedAt: string; usageCountry?: string; network?: string }[] }>('GET', `${at(e)}/sessions?limit=10`)
    ]);
    const last = sessions.data.find((s) => s.type === 'data' && s.usageCountry);
    if (last) seen(e.iccid, { country: countryName(last.usageCountry!), network: last.network ?? '', at: Date.parse(last.usageUpdatedAt) });
    return days.data.flatMap((d) => d.usage.filter((u) => u.type === 'data').map((u) => ({
      day: d.periodStart.slice(0, 10),
      country: u.usageCountry ? countryName(u.usageCountry) : '',
      usedMb: u.used / 1_048_576
    })));
  }

  // Unblocking takes a moment at the network. Until then Firsty still says “suspended”.
  const unblocking = new Map<string, number>();

  return {
    name: live ? 'Firsty' : 'Firsty (test account)',
    test: !live,
    switchesOnItself: true,
    check: () => call('GET', '/catalog/packages?limit=1'),
    webhookKey: get('FIRSTY_WEBHOOK_SECRET') ? 'FIRSTY_WEBHOOK_SECRET' : 'SUPPLIER_WEBHOOK_SECRET',

    line: async (iccid) => {
      const measuredAt = new Date().toISOString();
      const e = await find(iccid);
      const packages = (await current(e)).filter((p) => p.type === 'data' && p.usage?.unit === 'mb' && !['pending_activation', 'expired', 'removed'].includes(p.status));
      const line: SupplierLine = { iccid, status: statusOf(e), measuredAt };
      if (line.status !== 'blocked') unblocking.delete(iccid);
      else if ((unblocking.get(iccid) ?? 0) > Date.now()) line.status = undefined;
      if (!packages.length) return line;

      line.usedMb = packages.reduce((sum, p) => sum + p.usage.used, 0);
      line.limitMb = packages.some((p) => p.usage.total === null) ? -1 : packages.reduce((sum, p) => sum + (p.usage.total ?? 0), 0);
      const usable = packages.filter((p) => p.status !== 'exhausted');
      const ends = (usable.length ? usable : packages).map((p) => Date.parse(p.expiresAt ?? '')).filter(Number.isFinite);
      if (ends.length) line.expiresAt = new Date(Math.max(...ends)).toISOString();

      if (line.usedMb > 0 && (readAt.get(iccid) !== line.usedMb || packages.some((p) => p.status === 'throttled'))) {
        try {
          line.days = await history(e);
          readAt.set(iccid, line.usedMb);
        } catch (err) {
          // The totals are right without it. The next check tries again.
          console.warn('[firsty] history:', err instanceof Error ? err.message : err);
        }
      }
      const place = places.get(iccid);
      if (place) Object.assign(line, { country: place.country, network: place.network });
      return line;
    },

    activate: async (iccid, packageCode) => {
      const e = await find(iccid);
      if (!(await current(e)).length) {
        if (!packageCode) throw new Error('This eSIM came without a package. Pick one for this plan on the page Suppliers.');
        // A new key every hour, because Firsty repeats an old no.
        const refusals = Math.floor(Date.now() / 3_600_000);
        await order(e, packageCode, { key: `activate-${iccid}`, refusals, again: true, orderRef: '', beforeCents: null, costCents: null, askedAt: '', keep: async () => {} });
      }
      if (e.lifecycleStatus === 'active') return 'active';
      try {
        const { data } = await call<{ data: Esim }>('PATCH', `${at(e)}/lifecycle`, { operation: 'activate' }, randomUUID());
        return data.lifecycleStatus === 'active' ? 'active' : 'pending';
      } catch (err) {
        // Nothing to switch on by hand: it goes live by itself once it is installed.
        if (err instanceof Refused && err.status === 409) return 'pending';
        throw err;
      }
    },

    setBlocked: async (iccid, blocked) => {
      const e = await find(iccid);
      await call('PATCH', `${at(e)}/lifecycle`, { operation: blocked ? 'suspend' : 'reactivate' }, randomUUID());
      if (blocked) unblocking.delete(iccid);
      else unblocking.set(iccid, Date.now() + 10 * 60_000);
    },

    addPackage: async (iccid, packageCode, p) => order(await find(iccid), packageCode, p),

    newEsim: async (packageCode, p) => {
      const made = await orderOnce(
        p,
        async (key) => (await call<{ data: Esim }>('POST', '/esims', {
          externalProfileId: p.key,
          esimVariant: variant,
          packages: [{ planReference: packageCode, externalTransactionId: p.key }]
        }, key)).data,
        () => lookUp('externalProfileId', p.key)
      );
      iccidOf.set(made.esimReference, made.iccid);
      await p.keep({ orderRef: made.esimReference });
      // It is ours now, so nothing that goes wrong from here on may have it bought again.
      const e = made.activationCode ? made : (await call<{ data: Esim }>('GET', at(made)).catch(() => ({ data: made }))).data;
      if (!/^\d{18,22}$/.test(e.iccid) || !/^LPA:1\$[^$\s]+\$\S+$/i.test(e.activationCode ?? '')) {
        throw new NotReady(`Firsty made eSIM ${e.iccid}, but without an activation code yet.`);
      }
      return { iccid: e.iccid, activationCode: e.activationCode!, msisdn: (e.msisdns?.find((m) => m.primary) ?? e.msisdns?.[0])?.msisdn };
    },

    // Firsty doesn't say what its packages cost, and lists countries, not the networks in them.
    plans: async () => (await all<Plan>('/catalog/packages', { types: 'data', esimVariant: variant })).map((p): SupplierPlan => ({
      code: p.planReference,
      // Its own names are often only “10GB - 30 Days”.
      name: p.name.includes(p.coverage.regionName) ? p.name : `${p.coverage.regionName} ${p.name}`,
      dataMb: p.allowance.unlimited ? -1 : (p.allowance.count ?? 0),
      days: daysOf(p.validity),
      countries: p.coverage.countryCodes,
      region: p.coverage.regionName,
      recurring: p.recurring,
      note: [p.allowance.speedKbps && `At most ${speed(p.allowance.speedKbps)}.`, p.allowance.throttle && `After that it goes on at ${speed(p.allowance.throttle.speedKbps)}.`].filter(Boolean).join(' ')
    })),

    sendReportsTo: async (url, ours, haveSecret) => {
      const known = new Set((await call<{ data: { eventType: string }[] }>('GET', '/catalog/webhook-event-types')).data.map((t) => t.eventType));
      const eventTypes = REPORTS.filter((t) => known.has(t));
      const what = { url, eventTypes, ...(eventTypes.includes('package.usage.threshold') && { configuration: { 'package.usage.threshold': { thresholdPercents: THRESHOLDS } } }) };
      const there = await all<Endpoint>('/management/webhooks', {});
      const mine = there.find((e) => e.webhookEndpointReference === ours) ?? there.find((e) => e.url === url);
      if (!mine) {
        const { data } = await call<{ data: Endpoint }>('POST', '/management/webhooks', { ...what, description: 'Telebey' });
        return { ref: data.webhookEndpointReference, secret: data.signingSecret };
      }
      const ref = mine.webhookEndpointReference;
      const path = `/management/webhooks/${encodeURIComponent(ref)}`;
      if (mine.url !== url || !mine.active || eventTypes.some((t) => !mine.eventTypes.includes(t))) await call('PATCH', path, { ...what, active: true });
      // Firsty only shows a secret once. When we don't have it, a new one takes its place.
      if (haveSecret && ref === ours) return { ref };
      return { ref, secret: (await call<{ data: Endpoint }>('POST', `${path}/rotate-secret`)).data.signingSecret };
    },

    // Reports can be late, doubled or out of order, so they only say which line to look at again.
    readWebhook: (body, headers) => {
      if (![get('FIRSTY_WEBHOOK_SECRET'), get('SUPPLIER_WEBHOOK_SECRET')].some((secret) => signedByFirsty(body, headers, secret))) return null;
      const event = JSON.parse(body) as { type?: string; timestamp?: string; data?: { iccid?: string; esimReference?: string; newCountry?: string } };
      return {
        changed: async () => {
          const d = event.data;
          if (!d || !/^(esim|package)\./.test(event.type ?? '')) return [];
          const iccid = d.iccid ?? (d.esimReference ? (iccidOf.get(d.esimReference) ?? (await lookUp('esimReference', d.esimReference))?.iccid) : undefined);
          if (!iccid) return [];
          if (event.type === 'esim.mccswitch' && d.newCountry) seen(iccid, { country: countryName(d.newCountry), network: '', at: Date.parse(event.timestamp ?? '') || Date.now() });
          return [iccid];
        }
      };
    }
  };
}
