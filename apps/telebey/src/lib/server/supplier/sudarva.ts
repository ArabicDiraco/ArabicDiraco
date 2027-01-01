import { createHmac, timingSafeEqual } from 'node:crypto';
import { NotReady, orUnclear, Refused } from './refused';
import { setting } from './settings';
import type { Get, NewEsim, Supplier, SupplierLine, SupplierPlan } from './types';

/**
 * Sudarva, NOT PROVEN. No public documents for its API could be found, so the addresses and fields below are guesses. Ask Sudarva for its
 * documents and a test account, and check every call here against them before a customer pays. Admin and Go Live say the same.
 * Env: SUDARVA_API_URL, SUDARVA_API_KEY, SUDARVA_API_SECRET, SUPPLIER_WEBHOOK_SECRET.
 */
const TIMEOUT_MS = 15_000;

const str = (v: unknown, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const num = (v: unknown, min = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= min ? v : undefined);

function mapSudarvaStatus(raw: unknown): SupplierLine['status'] {
  const s = String(raw ?? '').toLowerCase();
  if (s === 'active' || s === 'live' || s === 'enabled') return 'active';
  if (s === 'suspended' || s === 'blocked' || s === 'disabled') return 'blocked';
  if (s === 'pending' || s === 'ready' || s === 'provisioned') return 'pending';
  return undefined;
}

export function sudarvaSupplier(get: Get = setting): Supplier {
  const base = get('SUDARVA_API_URL').replace(/\/+$/, '');
  const apiKey = get('SUDARVA_API_KEY');
  const apiSecret = get('SUDARVA_API_SECRET');
  if (!base || !apiKey) throw new Error('Set SUDARVA_API_URL and SUDARVA_API_KEY. Sudarva gives you both.');
  if (!/^https:\/\/|^http:\/\/localhost[:/]/.test(base)) throw new Error('SUDARVA_API_URL must start with https://.');

  const isSandbox = /sandbox|test|staging/i.test(base);

  async function call<T>(method: string, path: string, body?: unknown, key?: string): Promise<T> {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${apiKey}`,
        ...(apiSecret ? { 'x-sudarva-secret': apiSecret } : {}),
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(key ? { 'idempotency-key': key } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      throw new Refused(res.status, `Sudarva: ${str(data?.message || data?.error) ?? 'no reason given'}`);
    }
    return (data ?? {}) as T;
  }

  return {
    name: isSandbox ? 'Sudarva (sandbox)' : 'Sudarva',
    test: isSandbox,
    unproven: true,

    line: async (iccid) => {
      const r = await call<Record<string, unknown>>('GET', `/sims/${encodeURIComponent(iccid)}`);
      const d = (r.data ?? r) as Record<string, unknown>;
      return {
        iccid,
        status: mapSudarvaStatus(d.status),
        usedMb: num(d.used_mb ?? d.usedMb, 0),
        limitMb: num(d.limit_mb ?? d.limitMb, -1),
        expiresAt: str(d.expires_at ?? d.expiresAt, 40),
        country: str(d.country, 80),
        network: str(d.network, 80),
        measuredAt: new Date().toISOString()
      };
    },

    activate: async (iccid, packageCode) => {
      const r = await call<Record<string, unknown>>(
        'POST',
        `/sims/${encodeURIComponent(iccid)}/activate`,
        { bundle_code: packageCode },
        `activate-${iccid}`
      );
      return mapSudarvaStatus((r.data as Record<string, unknown> | undefined)?.status ?? r.status) === 'active' ? 'active' : 'pending';
    },

    setBlocked: async (iccid, blocked) => {
      await call('POST', `/sims/${encodeURIComponent(iccid)}/${blocked ? 'suspend' : 'reactivate'}`, {});
    },

    addPackage: async (iccid, packageCode, p) => {
      await orUnclear(() => call('POST', `/sims/${encodeURIComponent(iccid)}/bundles`, { bundle_code: packageCode, reference: p.key }, p.key));
    },

    newEsim: async (packageCode, p) => {
      const r = await orUnclear(() => call<Record<string, unknown>>('POST', '/sims/esim', { bundle_code: packageCode, reference: p.key }, p.key));
      const d = (r.data ?? r) as Record<string, unknown>;
      const esim: NewEsim = {
        iccid: str(d.iccid, 22) ?? '',
        activationCode: str(d.activation_code ?? d.activationCode ?? d.lpa, 300) ?? '',
        imsi: str(d.imsi, 15),
        msisdn: str(d.msisdn, 20)
      };
      if (!/^89\d{16,18}$/.test(esim.iccid) || !/^LPA:1\$[^$\s]+\$\S+$/i.test(esim.activationCode)) {
        throw new NotReady('Sudarva returned an eSIM without a valid ICCID or LPA activation code.');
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
      const r = await call<{ data?: Array<Record<string, unknown>> }>('GET', '/bundles');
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
      const secret = get('SUPPLIER_WEBHOOK_SECRET');
      const sig = headers.get('x-sudarva-signature') ?? headers.get('x-webhook-signature');
      if (!secret || !sig) return null;
      const expected = createHmac('sha256', secret).update(body).digest('hex');
      const a = Buffer.from(expected, 'utf8');
      const b = Buffer.from(sig.trim().replace(/^sha256=/i, ''), 'utf8');
      if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
      const ev = JSON.parse(body) as { data?: { iccid?: string; status?: string; used_mb?: number } };
      if (!ev.data?.iccid) return [];
      return [{ iccid: ev.data.iccid, status: mapSudarvaStatus(ev.data.status), usedMb: num(ev.data.used_mb, 0), measuredAt: new Date().toISOString() }];
    }
  };
}
