import { randomBytes } from 'node:crypto';
import { circuitStatus, withCircuitBreaker } from '../core/resilience';
import { measured, providerCatalog, seemsDown, sellersNow, spnStatus, supplierName, tell } from '../supplier';
import type { NewEsim, Purchase, Supplier, SupplierLine, SupplierPlan } from '../supplier/types';

/**
 * One and the same contract for every telecom provider, over the connections in ../supplier: what a provider can do, and whether it answers.
 *
 * Customers' eSIMs aren't bought through here but in ../simFlow, which knows what was paid and buys nothing twice. That is why everything that
 * costs money asks for a `Purchase`, and only ../supplier/book makes one.
 */

export type ProviderCapability =
  | 'getProducts'
  | 'getCoverage'
  | 'getPricing'
  | 'createSubscription'
  | 'activateSim'
  | 'provisionEsim'
  | 'getUsage'
  | 'suspendService'
  | 'reactivateService'
  | 'terminateService'
  | 'getAccountStatus'
  | 'processWebhook';

export type CapabilityMap = Record<ProviderCapability, boolean>;

export interface ProviderPricing {
  productCode: string;
  priceCents: number;
  currency: string;
}

export interface ProviderSubscriptionResult {
  subscriptionId: string;
  iccid: string;
  activationCode?: string;
  status: 'pending' | 'active';
}

export interface ProviderHealth {
  providerId: string;
  name: string;
  healthy: boolean;
  sandbox: boolean;
  circuit: ReturnType<typeof providerCircuit>;
  latencyMs: number;
  checkedAt: string;
  error?: string;
}

export interface ITelecomProvider {
  readonly id: string;
  readonly name: string;
  readonly sandbox: boolean;
  readonly capabilities: CapabilityMap;
  /** `countries` are ISO codes, for a provider that lists its packages country by country. */
  getProducts(countries?: string[]): Promise<SupplierPlan[]>;
  getCoverage(): Promise<{ country: string; networks: string[] }[]>;
  getPricing(productCode: string, countries?: string[]): Promise<ProviderPricing | null>;
  createSubscription(input: { productCode: string; purchase: Purchase; dataMb: number }): Promise<ProviderSubscriptionResult>;
  activateSim(iccid: string, productCode: string, dataMb: number): Promise<'active' | 'pending'>;
  provisionEsim(productCode: string, purchase: Purchase, dataMb: number): Promise<NewEsim>;
  getUsage(iccid: string): Promise<SupplierLine>;
  suspendService(iccid: string): Promise<void>;
  reactivateService(iccid: string): Promise<void>;
  /** Gives back an eSIM that nobody used. */
  terminateService(iccid: string): Promise<void>;
  getAccountStatus(iccid: string): Promise<{ iccid: string; status: string; expiresAt?: string }>;
  processWebhook(rawBody: string, headers: Headers): Promise<SupplierLine[] | { changed: string[] } | null>;
  healthCheck(): Promise<ProviderHealth>;
}

export class ProviderCapabilityError extends Error {
  readonly code = 'PROVIDER_CAPABILITY_UNSUPPORTED';
  constructor(providerName: string, capability: ProviderCapability) {
    super(`Provider "${providerName}" does not support operation "${capability}".`);
  }
}

export function assertCapability(provider: ITelecomProvider, cap: ProviderCapability): void {
  if (!provider.capabilities[cap]) {
    throw new ProviderCapabilityError(provider.name, cap);
  }
}

/**
 * Open means: three calls in a row without an answer. Then the routine checks leave this supplier alone until it answers again. It follows the
 * real calls, such as those for customers' orders, and not only the ones made here.
 */
export function providerCircuit(id: string) {
  if (id === MOCK) return circuitStatus(`provider:${id}`);
  const m = measured(id);
  return {
    name: `provider:${id}`,
    state: seemsDown(id) ? ('OPEN' as const) : m.unansweredInARow > 0 ? ('HALF_OPEN' as const) : ('CLOSED' as const),
    failures: m.unansweredInARow,
    successes: m.calls - m.unanswered,
    openedAt: seemsDown(id) && m.lastUnansweredAt ? Date.parse(m.lastUnansweredAt) : 0,
    lastError: m.unansweredInARow > 0 ? m.problem : ''
  };
}

async function health(p: { id: string; name: string; sandbox: boolean }, call: () => Promise<unknown>): Promise<ProviderHealth> {
  const start = performance.now();
  let error = '';
  try {
    await call();
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }
  return {
    providerId: p.id,
    name: p.name,
    healthy: !error,
    sandbox: p.sandbox,
    circuit: providerCircuit(p.id),
    latencyMs: Number((performance.now() - start).toFixed(1)),
    checkedAt: new Date().toISOString(),
    ...(error && { error })
  };
}

/** Puts a supplier behind the contract. */
export function wrapSupplierAsProvider(id: string, s: Supplier): ITelecomProvider {
  const able = <K extends keyof Supplier>(name: K, cap: ProviderCapability): NonNullable<Supplier[K]> => {
    const has = s[name];
    if (has === undefined) throw new ProviderCapabilityError(s.name, cap);
    return has as NonNullable<Supplier[K]>;
  };
  const provider: ITelecomProvider = {
    id,
    name: s.name,
    sandbox: Boolean(s.test),
    capabilities: {
      getProducts: !!s.plans,
      getCoverage: !!(s.coverage ?? s.plans),
      getPricing: !!s.plans,
      createSubscription: true,
      activateSim: true,
      provisionEsim: true,
      getUsage: true,
      suspendService: !s.cantBlock,
      reactivateService: !s.cantBlock,
      terminateService: !!s.refund,
      getAccountStatus: true,
      processWebhook: true
    },
    async getProducts(countries = []) {
      able('plans', 'getProducts');
      return tell(id, (x) => x.plans!(countries));
    },
    async getCoverage() {
      if (s.coverage) return tell(id, (x) => x.coverage!());
      const found = new Map<string, Set<string>>();
      for (const p of await provider.getProducts()) {
        for (const c of p.countries) found.set(c, new Set([...(found.get(c) ?? []), ...(p.countries.length === 1 ? (p.networks ?? []) : [])]));
      }
      return [...found].map(([country, networks]) => ({ country, networks: [...networks] }));
    },
    async getPricing(productCode, countries = []) {
      const cost = (await provider.getProducts(countries)).find((p) => p.code === productCode)?.cost;
      return cost ? { productCode, priceCents: cost.cents, currency: cost.currency } : null;
    },
    async createSubscription({ productCode, purchase, dataMb }) {
      const esim = await provider.provisionEsim(productCode, purchase, dataMb);
      return { subscriptionId: purchase.key, iccid: esim.iccid, activationCode: esim.activationCode, status: 'pending' };
    },
    activateSim: (iccid, productCode, dataMb) => tell(id, (x) => x.activate(iccid, productCode, dataMb)),
    provisionEsim: (productCode, purchase, dataMb) => tell(id, (x) => x.newEsim(productCode, purchase, dataMb)),
    getUsage: (iccid) => tell(id, (x) => x.line(iccid)),
    async suspendService(iccid) {
      assertCapability(provider, 'suspendService');
      await tell(id, (x) => x.setBlocked(iccid, true));
    },
    async reactivateService(iccid) {
      assertCapability(provider, 'reactivateService');
      await tell(id, (x) => x.setBlocked(iccid, false));
    },
    async terminateService(iccid) {
      able('refund', 'terminateService');
      await tell(id, (x) => x.refund!(iccid));
    },
    async getAccountStatus(iccid) {
      const line = await provider.getUsage(iccid);
      return { iccid: line.iccid, status: line.status ?? 'unknown', expiresAt: line.expiresAt };
    },
    async processWebhook(rawBody, headers) {
      const parsed = s.readWebhook(rawBody, headers);
      if (!parsed) return null;
      return Array.isArray(parsed) ? parsed : { changed: await parsed.changed() };
    },
    healthCheck: () => health(provider, () => tell(id, async (x) => (x.check ? x.check() : x.coverage ? x.coverage() : x.plans?.([]))))
  };
  return provider;
}

const MOCK = 'mock';
/**
 * A provider that only exists inside this server, for tests and for trying the API. It isn't a supplier: no customer ever gets an eSIM from it, and
 * a server in production doesn't have it.
 */
export function createMockTelecomProvider(opts: { failNextCalls?: number } = {}): ITelecomProvider {
  let failuresRemaining = opts.failNextCalls ?? 0;
  const lines = new Map<string, SupplierLine & { status: 'pending' | 'active' | 'blocked' }>();
  const guarded = <T>(work: () => T): Promise<T> =>
    withCircuitBreaker(`provider:${MOCK}`, async () => {
      if (failuresRemaining > 0) {
        failuresRemaining--;
        throw new Error('Simulated mock provider outage');
      }
      return work();
    });
  const lineOf = (iccid: string) => {
    const line = lines.get(iccid);
    if (!line) throw new Error(`Mock SIM ${iccid} not found`);
    return line;
  };
  const products: SupplierPlan[] = [
    { code: 'mock_uae_10gb', name: 'Mock UAE 10GB (Test Only)', dataMb: 10240, days: 30, countries: ['AE'], region: 'UAE', cost: { cents: 1400, currency: 'USD' } },
    { code: 'mock_saudi_10gb', name: 'Mock Saudi 10GB (Test Only)', dataMb: 10240, days: 30, countries: ['SA'], region: 'Saudi Arabia', cost: { cents: 1600, currency: 'USD' } }
  ];

  const provider: ITelecomProvider = {
    id: MOCK,
    name: 'Telebey Mock Telecom Provider',
    sandbox: true,
    capabilities: {
      getProducts: true,
      getCoverage: true,
      getPricing: true,
      createSubscription: true,
      activateSim: true,
      provisionEsim: true,
      getUsage: true,
      suspendService: true,
      reactivateService: true,
      terminateService: true,
      getAccountStatus: true,
      processWebhook: true
    },
    getProducts: () => guarded(() => products),
    getCoverage: () => guarded(() => [
      { country: 'United Arab Emirates', networks: ['Test network 1', 'Test network 2'] },
      { country: 'Saudi Arabia', networks: ['Test network 3'] }
    ]),
    getPricing: (productCode) => guarded(() => {
      const cost = products.find((p) => p.code === productCode)?.cost;
      return cost ? { productCode, priceCents: cost.cents, currency: cost.currency } : null;
    }),
    provisionEsim: (_productCode, purchase, dataMb) => guarded(() => {
      const iccid = `8997100${String(parseInt(randomBytes(5).toString('hex'), 16)).padStart(13, '0').slice(-13)}`;
      lines.set(iccid, { iccid, status: 'pending', usedMb: 0, limitMb: dataMb, expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString() });
      return { iccid, activationCode: `LPA:1$mock.smdp.telebey.test$${purchase.key.slice(0, 16)}` };
    }),
    async createSubscription({ productCode, purchase, dataMb }) {
      const esim = await provider.provisionEsim(productCode, purchase, dataMb);
      return { subscriptionId: `mock_sub_${esim.iccid.slice(-8)}`, iccid: esim.iccid, activationCode: esim.activationCode, status: 'pending' };
    },
    activateSim: (iccid) => guarded(() => {
      lineOf(iccid).status = 'active';
      return 'active' as const;
    }),
    getUsage: (iccid) => guarded(() => ({ ...lineOf(iccid), measuredAt: new Date().toISOString() })),
    suspendService: (iccid) => guarded(() => void (lineOf(iccid).status = 'blocked')),
    reactivateService: (iccid) => guarded(() => void (lineOf(iccid).status = 'active')),
    terminateService: (iccid) => guarded(() => void lines.delete(iccid)),
    async getAccountStatus(iccid) {
      const line = await provider.getUsage(iccid);
      return { iccid, status: line.status ?? 'unknown', expiresAt: line.expiresAt };
    },
    async processWebhook(rawBody) {
      const parsed = JSON.parse(rawBody) as { iccid?: string; status?: 'active' | 'blocked' };
      return parsed.iccid ? [{ iccid: parsed.iccid, status: parsed.status ?? 'active' }] : null;
    },
    healthCheck: () => health(provider, () => provider.getCoverage())
  };
  return provider;
}

/** Everybody new eSIMs are bought from, the first choice first. Empty while everything goes by hand. */
export function telecomProviders(): ITelecomProvider[] {
  if ((process.env.SUPPLIER ?? '').trim().toLowerCase() === MOCK && process.env.NODE_ENV !== 'production') return [createMockTelecomProvider()];
  return sellersNow().flatMap((s) => (s.supplier ? [wrapSupplierAsProvider(s.id, s.supplier)] : []));
}

/** The first choice, or null when everything goes by hand. */
export const activeTelecomProvider = (): ITelecomProvider | null => telecomProviders()[0] ?? null;

const summary = (p: ITelecomProvider) => ({ id: p.id, name: p.name, sandbox: p.sandbox, capabilities: p.capabilities, circuit: providerCircuit(p.id) });

/** For /api/v1/providers and Admin. */
export function providersOverview() {
  const all = telecomProviders();
  return {
    activeProvider: all[0] ? summary(all[0]) : null,
    activeProviders: all.map(summary),
    catalog: providerCatalog().map((p) => ({ ...p, measured: measured(p.id), name: supplierName(p.id) })),
    spn: spnStatus()
  };
}
