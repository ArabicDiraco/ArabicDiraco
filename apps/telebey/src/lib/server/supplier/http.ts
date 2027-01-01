import { verifySigned } from '../payments';
import { NotReady, orUnclear, Refused } from './refused';
import { setting } from './settings';
import type { Get, NewEsim, Supplier, SupplierLine } from './types';

/**
 * A supplier, or a small service in front of one, that speaks the contract in docs/telecom.md.
 * SUPPLIER_API_URL, SUPPLIER_API_KEY and SUPPLIER_WEBHOOK_SECRET.
 */
const text = (v: unknown, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const amount = (v: unknown, min: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min ? v : undefined);
const moment = (v: unknown) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : undefined);
const encode = encodeURIComponent;

function readLine(raw: unknown, iccid?: string): SupplierLine {
  const r = (raw ?? {}) as Record<string, unknown>;
  const id = iccid ?? text(r.iccid, 22);
  if (!id) throw new Error('A line came without its SIM number.');
  return {
    iccid: id,
    status: r.status === 'active' || r.status === 'pending' || r.status === 'blocked' ? r.status : undefined,
    usedMb: amount(r.usedMb, 0),
    limitMb: amount(r.limitMb, -1),
    expiresAt: moment(r.expiresAt),
    country: text(r.country, 80),
    network: text(r.network, 80),
    measuredAt: moment(r.measuredAt)
  };
}

export function httpSupplier(get: Get = setting): Supplier {
  const base = get('SUPPLIER_API_URL').replace(/\/+$/, '');
  const apiKey = get('SUPPLIER_API_KEY');
  if (!/^https?:\/\//.test(base) || !apiKey) throw new Error('Set SUPPLIER_API_URL and SUPPLIER_API_KEY.');

  async function call(method: string, path: string, body?: unknown, key?: string): Promise<Record<string, unknown>> {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${apiKey}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(key ? { 'idempotency-key': key } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(12_000)
    });
    const answer = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) throw new Refused(res.status, text(answer?.error));
    return answer ?? {};
  }

  return {
    name: text(get('SUPPLIER_NAME')) ?? new URL(base).host,
    line: async (iccid) => readLine(await call('GET', `/lines/${encode(iccid)}`), iccid),
    activate: async (iccid, packageCode) =>
      (await call('POST', `/lines/${encode(iccid)}/activate`, { package: packageCode }, `activate-${iccid}`)).status === 'active' ? 'active' : 'pending',
    setBlocked: async (iccid, blocked) => void (await call('POST', `/lines/${encode(iccid)}/${blocked ? 'block' : 'unblock'}`, {})),
    // The same key again gives the same answer, so after no answer it can simply go again.
    addPackage: async (iccid, packageCode, p) => void (await orUnclear(() => call('POST', `/lines/${encode(iccid)}/packages`, { package: packageCode }, p.key))),
    newEsim: async (packageCode, p) => {
      const r = await orUnclear(() => call('POST', '/esims', { package: packageCode }, p.key));
      const esim: NewEsim = { iccid: text(r.iccid, 22) ?? '', activationCode: text(r.activationCode, 300) ?? '', imsi: text(r.imsi, 15), msisdn: text(r.msisdn, 20), apn: text(r.apn, 100) };
      if (!/^89\d{16,18}$/.test(esim.iccid) || !/^LPA:1\$[^$\s]+\$\S+$/i.test(esim.activationCode)) throw new NotReady('The new eSIM came without a valid SIM number or activation code.');
      return esim;
    },
    coverage: async () => {
      const { items } = await call('GET', '/coverage');
      if (!Array.isArray(items)) return [];
      return items.map((i) => ({ country: text(i?.country, 80) ?? '', networks: (Array.isArray(i?.networks) ? i.networks : []).map((n: unknown) => text(n, 60)).filter(Boolean) as string[] })).filter((i) => i.country);
    },
    readWebhook: (body, headers) => {
      if (!verifySigned(body, headers.get('telebey-signature'), get('SUPPLIER_WEBHOOK_SECRET'))) return null;
      const { lines } = JSON.parse(body) as { lines?: unknown[] };
      return (Array.isArray(lines) ? lines : []).slice(0, 1000).map((l) => readLine(l));
    }
  };
}
