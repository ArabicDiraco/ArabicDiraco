import { createPublicKey, verify } from 'node:crypto';
import { neverAsked, noAnswer, NotReady, reason, Refused, Unclear } from './refused';
import { setting } from './settings';
import type { Get, Supplier, SupplierLine } from './types';

/**
 * Telnyx Wireless, after its own library (npm `telnyx` 7.35) and https://developers.telnyx.com/api-reference/sim-cards. docs/telecom.md has
 * the setup. TELNYX_API_KEY, and if you want TELNYX_SIM_CARD_GROUP_ID, TELNYX_SPN, TELNYX_PUBLIC_KEY.
 *
 * Telnyx bills by use. It has no packages and no end dates, only a counter per month and a limit for each SIM. So Telebey sets the limit to
 * what was paid for, and stops a line when its plan is over.
 */
const LIVE = 'https://api.telnyx.com/v2';
// https://telnyx.com/release-notes/telnyx-whitelabel-esim
const APN = 'data00.telnyx';
const READ_MS = 12_000;
const WRITE_MS = 60_000;

interface Amount { amount?: string; unit?: string }
interface Problem { title?: string; detail?: string }
interface Bought { data?: Card[]; errors?: Problem[] }
interface Card {
  id: string; iccid: string; imsi?: string; msisdn?: string; status?: { value?: string }; actions_in_progress?: boolean;
  data_limit?: Amount | null; current_billing_period_consumed_data?: Amount | null;
}

const wait = (seconds: number) => new Promise((r) => setTimeout(r, seconds * 1000));
/** Our own packages count 1024 MB in a GB. */
function inMb(v?: Amount | null): number | undefined {
  const n = Number(v?.amount);
  if (!v?.amount || !Number.isFinite(n) || n < 0) return undefined;
  const unit = (v.unit ?? '').toUpperCase();
  return unit === 'MB' ? n : unit === 'GB' ? n * 1024 : unit === 'KB' ? n / 1024 : undefined;
}

function statusOf(card: Card): SupplierLine['status'] {
  if (card.actions_in_progress) return undefined; // still changing
  const value = card.status?.value ?? '';
  if (value === 'enabled' || value === 'data_limit_exceeded') return 'active';
  if (value === 'disabled') return 'blocked';
  return ['registering', 'enabling', 'setting_standby', 'standby'].includes(value) ? 'pending' : undefined;
}

/** Ed25519 over "timestamp|body", at most five minutes old. `key` is the public key from the Telnyx portal. */
export function signedByTelnyx(body: string, headers: Headers, key = '', now = Date.now()): boolean {
  const at = headers.get('telnyx-timestamp') ?? '';
  const raw = Buffer.from(key.trim(), 'base64');
  const signature = Buffer.from(headers.get('telnyx-signature-ed25519') ?? '', 'base64');
  if (raw.length !== 32 || signature.length !== 64 || !/^\d+$/.test(at) || Math.abs(now / 1000 - Number(at)) > 300) return false;
  const open = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: raw.toString('base64url') }, format: 'jwk' });
  return verify(null, Buffer.from(`${at}|${body}`), open, signature);
}

/** Every piece of text in a report, wherever it stands. */
function words(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(words) : [];
}

export function telnyxSupplier(get: Get = setting): Supplier {
  const base = get('TELNYX_API_URL').replace(/\/+$/, '') || LIVE;
  const apiKey = get('TELNYX_API_KEY');
  const group = get('TELNYX_SIM_CARD_GROUP_ID') || get('TELNYX_SIM_GROUP_ID');
  const spn = get('TELNYX_SPN');
  if (!apiKey) throw new Error('Set TELNYX_API_KEY.');
  if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(base)) throw new Error('TELNYX_API_URL must start with https://.');
  if (spn && !/^[A-Za-z0-9 ]+$/.test(spn)) throw new Error('TELNYX_SPN can only have letters, numbers and spaces.');

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: { accept: 'application/json', authorization: `Bearer ${apiKey}`, ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(method === 'GET' ? READ_MS : WRITE_MS)
      });
      const answer = (await res.json().catch(() => null)) as (T & { errors?: Problem[] }) | null;
      if (res.ok && answer) return answer;
      if (res.status === 429 && attempt < 3) {
        await wait(Math.min(30, Number(res.headers.get('retry-after')) || 2 ** attempt));
        continue;
      }
      const why = answer?.errors?.[0];
      throw new Refused(res.status, res.status === 401 ? 'Telnyx doesn’t accept this key' : (why?.detail ?? why?.title));
    }
  }

  // Reports can name a card by its id at Telnyx.
  const iccidOf = new Map<string, string>();
  const list = async (filter: 'iccid' | 'tags', value: string) => {
    const { data = [] } = await call<{ data?: Card[] }>('GET', `/sim_cards?${new URLSearchParams({ [`filter[${filter}]`]: value })}`);
    for (const card of data) iccidOf.set(card.id, card.iccid);
    return data;
  };
  async function find(iccid: string): Promise<Card> {
    // Telnyx also gives cards that only have this in their number.
    const card = /^\d{18,22}$/.test(iccid) ? (await list('iccid', iccid)).find((c) => c.iccid === iccid) : undefined;
    if (!card) throw new Error('Telnyx doesn’t know this SIM number.');
    return card;
  }
  const at = (card: Card) => `/sim_cards/${encodeURIComponent(card.id)}`;
  const act = (card: Card, action: 'enable' | 'disable' | 'set_standby') => call('POST', `${at(card)}/actions/${action}`);

  async function setLimit(card: Card, monthMb: number): Promise<void> {
    const now = inMb(card.data_limit);
    if (monthMb < 0) {
      if (now !== undefined) throw new Error('This SIM has a data limit at Telnyx, and its plan has none. Take the limit off in the Telnyx portal.');
      return;
    }
    const most = Math.max(1, Math.ceil(monthMb));
    if (now === undefined || Math.abs(now - most) >= 1) await call('PATCH', at(card), { data_limit: { amount: String(most), unit: 'MB' } });
  }

  return {
    name: 'Telnyx',
    // Bought on standby, an eSIM goes on when it first uses data.
    switchesOnItself: true,
    webhookKey: 'TELNYX_PUBLIC_KEY',

    line: async (iccid) => {
      const card = await find(iccid);
      return { iccid, status: statusOf(card), monthMb: inMb(card.current_billing_period_consumed_data), measuredAt: new Date().toISOString() };
    },

    activate: async (iccid, _code, dataMb) => {
      const card = await find(iccid);
      await setLimit(card, dataMb < 0 ? -1 : (inMb(card.current_billing_period_consumed_data) ?? 0) + dataMb);
      if (statusOf(card) === 'active') return 'active';
      await act(card, 'enable');
      return 'pending';
    },

    setBlocked: async (iccid, blocked) => void (await act(await find(iccid), blocked ? 'disable' : 'set_standby')),

    limit: async (iccid, monthMb, wasStopped) => {
      const card = await find(iccid);
      const off = card.status?.value === 'disabled' || card.status?.value === 'disabling';
      if (monthMb === 0) {
        if (!off) await act(card, 'disable');
        return;
      }
      await setLimit(card, monthMb);
      if (off && wasStopped) await act(card, 'set_standby');
    },

    newEsim: async (_code, p, dataMb) => {
      // Telnyx has no way to send a purchase twice safely. So each one has a tag of its own, and is looked for first.
      const tag = p.key.replace(/[^\w-]/g, '-');
      const look = () => list('tags', tag).catch((err) => { throw new Unclear(`Telnyx didn’t say whether it was bought: ${reason(err)}`); });
      let card: Card | undefined = (p.again ? await look() : await list('tags', tag))[0];
      if (!card) {
        const { data = [], errors = [] } = await call<Bought>('POST', '/actions/purchase/esims', {
          amount: 1,
          status: 'standby',
          tags: [tag],
          ...(group ? { sim_card_group_id: group } : {}),
          ...(spn ? { product: 'whitelabel', whitelabel_name: spn } : {})
        }).catch(async (err): Promise<Bought> => {
          if (neverAsked(err) || !noAnswer(err)) throw err;
          const bought = await look();
          if (bought.length) return { data: bought };
          if (err instanceof Refused) throw err;
          throw new Unclear('Telnyx didn’t answer in time.');
        });
        card = data[0];
        if (!card?.id) throw new Error(errors[0]?.detail ?? errors[0]?.title ?? 'Telnyx sold no eSIM.');
        iccidOf.set(card.id, card.iccid);
      }
      // Tried again after the first use when this fails, so it doesn't keep the eSIM from the customer.
      await setLimit(card, dataMb).catch((err) => console.warn('[telnyx] limit:', err instanceof Error ? err.message : err));
      let code = '';
      for (let n = 0; n < 5 && !code; n++) {
        if (n) await wait(2);
        code = (await call<{ data?: { activation_code?: string } }>('GET', `${at(card)}/activation_code`).catch(() => null))?.data?.activation_code ?? '';
      }
      if (!/^\d{18,22}$/.test(card.iccid) || !/^LPA:1\$[^$\s]+\$\S+$/i.test(code)) {
        throw new NotReady(`Telnyx sold eSIM ${card.iccid}, but without an activation code yet.`);
      }
      return { iccid: card.iccid, activationCode: code, imsi: card.imsi, msisdn: card.msisdn, apn: APN };
    },

    // The library doesn't say what a report about a SIM looks like. So a signed one only says which of our lines to look at again.
    readWebhook: (body, headers) => {
      if (!signedByTelnyx(body, headers, get('TELNYX_PUBLIC_KEY'))) return null;
      const said = words(JSON.parse(body));
      return { changed: async () => [...new Set(said.map((w) => (/^\d{18,22}$/.test(w) ? w : iccidOf.get(w))).filter((i): i is string => !!i))] };
    }
  };
}
