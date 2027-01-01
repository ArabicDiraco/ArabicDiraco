import { createHmac, timingSafeEqual } from 'node:crypto';
import { NotReady, orUnclear, Refused } from './refused';
import { setting } from './settings';
import type { Get, NewEsim, Supplier, SupplierLine, SupplierPlan } from './types';

/**
 * MirageTEL, NOT PROVEN. No public documents for its API could be found, so the addresses and fields below are guesses. Ask MirageTEL for its
 * documents and a test account, and check every call here against them before a customer pays. Admin and Go Live say the same.
 * Env: MIRAGETEL_API_URL, MIRAGETEL_API_KEY, MIRAGETEL_API_SECRET, SUPPLIER_WEBHOOK_SECRET.
 */
const TIMEOUT_MS = 15_000;

const str = (v: unknown, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const num = (v: unknown, min = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= min ? v : undefined);

function verifyHmac(body: string, sig: string | null, secret?: string): boolean {
  const key = (secret ?? '').trim();
  if (!key || !sig) return false;
  const expected = createHmac('sha256', key).update(body).digest('hex');
  const provided = sig.trim().replace(/^sha256=/i, '');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

function mapStatus(raw: unknown): SupplierLine['status'] {
  const s = String(raw ?? '').toLowerCase();
  if (s === 'active' || s === 'enabled' || s === 'in_use') return 'active';
  if (s === 'suspended' || s === 'blocked' || s === 'disabled' || s === 'terminated') return 'blocked';
  if (s === 'pending' || s === 'ready' || s === 'preactive' || s === 'installed') return 'pending';
  return undefined;
}

export function miragetelSupplier(get: Get = setting): Supplier {
  const base = get('MIRAGETEL_API_URL').replace(/\/+$/, '');
  const apiKey = get('MIRAGETEL_API_KEY');
  const apiSecret = get('MIRAGETEL_API_SECRET');
  if (!base || !apiKey) throw new Error('Set MIRAGETEL_API_URL and MIRAGETEL_API_KEY. MirageTEL gives you both.');
  if (!/^https:\/\/|^http:\/\/localhost[:/]/.test(base)) throw new Error('MIRAGETEL_API_URL must start with https://.');

  const isSandbox = /sandbox|test|staging/i.test(base);

  async function call<T>(method: string, path: string, body?: unknown, key?: string): Promise<T> {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${apiKey}`,
        ...(apiSecret ? { 'x-api-secret': apiSecret } : {}),
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(key ? { 'idempotency-key': key } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      throw new Refused(res.status, `MirageTEL: ${str(data?.message || data?.error) ?? 'no reason given'}`);
    }
    return (data ?? {}) as T;
  }

  return {
    name: isSandbox ? 'MirageTEL (sandbox)' : 'MirageTEL',
    test: isSandbox,
    unproven: true,

    line: async (iccid) => {
      const r = await call<Record<string, unknown>>('GET', `/esims/${encodeURIComponent(iccid)}`);
      const item = (r.data ?? r) as Record<string, unknown>;
      return {
        iccid,
        status: mapStatus(item.status),
        usedMb: num(item.used_mb ?? item.usedMb, 0),
        limitMb: num(item.limit_mb ?? item.limitMb, -1),
        expiresAt: str(item.expires_at ?? item.expiresAt, 40),
        country: str(item.country, 80),
        network: str(item.network, 80),
        measuredAt: new Date().toISOString()
      };
    },

    activate: async (iccid, packageCode) => {
      const r = await call<Record<string, unknown>>(
        'POST',
        `/esims/${encodeURIComponent(iccid)}/activate`,
        { package_code: packageCode },
        `activate-${iccid}`
      );
      return mapStatus((r.data as Record<string, unknown> | undefined)?.status ?? r.status) === 'active' ? 'active' : 'pending';
    },

    setBlocked: async (iccid, blocked) => {
      await call('POST', `/esims/${encodeURIComponent(iccid)}/${blocked ? 'suspend' : 'resume'}`, {});
    },

    addPackage: async (iccid, packageCode, p) => {
      await orUnclear(() => call('POST', `/esims/${encodeURIComponent(iccid)}/topup`, { package_code: packageCode, reference: p.key }, p.key));
    },

    newEsim: async (packageCode, p) => {
      const r = await orUnclear(() => call<Record<string, unknown>>('POST', '/esims/orders', { package_code: packageCode, reference: p.key }, p.key));
      const item = (r.data ?? r) as Record<string, unknown>;
      const esim: NewEsim = {
        iccid: str(item.iccid, 22) ?? '',
        activationCode: str(item.activation_code ?? item.activationCode ?? item.lpa, 300) ?? '',
        imsi: str(item.imsi, 15),
        msisdn: str(item.msisdn, 20)
      };
      if (!/^89\d{16,18}$/.test(esim.iccid) || !/^LPA:1\$[^$\s]+\$\S+$/i.test(esim.activationCode)) {
        throw new NotReady('MirageTEL returned an eSIM without a valid ICCID or LPA activation code.');
      }
      return esim;
    },

    coverage: async () => {
      const r = await call<{ data?: Array<{ country?: string; networks?: string[] }> }>('GET', '/coverage');
      return (r.data ?? [])
        .filter((c) => str(c.country))
        .map((c) => ({ country: str(c.country, 80)!, networks: Array.isArray(c.networks) ? c.networks.map(String) : [] }));
    },

    plans: async () => {
      const r = await call<{ data?: Array<Record<string, unknown>> }>('GET', '/packages');
      return (r.data ?? []).map((p): SupplierPlan => ({
        code: str(p.code ?? p.id, 120) ?? '',
        name: str(p.name, 160) ?? '',
        dataMb: num(p.data_mb ?? p.dataMb, -1) ?? 0,
        days: num(p.validity_days, 1) ?? null,
        region: str(p.region, 80),
        countries: Array.isArray(p.countries) ? p.countries.map((c) => String(c).toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)) : [],
        recurring: p.recurring === true
      })).filter((p) => p.code);
    },

    readWebhook: (body, headers) => {
      const sig = headers.get('x-miragetel-signature') ?? headers.get('x-webhook-signature');
      if (!verifyHmac(body, sig, get('SUPPLIER_WEBHOOK_SECRET'))) return null;
      const ev = JSON.parse(body) as { data?: { iccid?: string; status?: string; used_mb?: number } };
      if (!ev.data?.iccid) return [];
      return [{ iccid: ev.data.iccid, status: mapStatus(ev.data.status), usedMb: num(ev.data.used_mb, 0), measuredAt: new Date().toISOString() }];
    }
  };
}
