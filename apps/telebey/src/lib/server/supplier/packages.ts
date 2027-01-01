import { loadGeoConfig } from '@arabicdiraco/geo-guard';
import type { InStatement, Row } from '@libsql/client';
import { PARTS } from '$lib/countries';
import { listCountries } from '../telebeySiteStore';
import { getDb, listPlans, type ApiPlan, type ApiSim } from '../telebeyStore';
import { ask, sellersNow, supplier, type Seller } from './index';
import { inBackground } from './pace';
import type { SupplierPlan } from './types';

/**
 * Which package of which supplier belongs to a plan. The server reads what each supplier sells and finds the right one: at least what the
 * customer pays for, in every country of the plan, and for less than its price. Somebody can also pick one in Admin, and that one wins.
 */

/** In place of a package, in Admin: don't buy this plan here. */
export const NOT_HERE = '-';

export interface Choice {
  supplier: string;
  code: string;
  name: string;
  /** What the package holds. Null when the supplier has no list and nobody knows. */
  dataMb: number | null;
  days: number | null;
  /** In US cents. Null when nobody knows. */
  costCents: number | null;
  /** The supplier says what it costs, so nobody has to fill that in. */
  saysCost: boolean;
  picked: boolean;
}
export interface NoChoice {
  supplier: string;
  problem: string;
  hints: Hint[];
  /** Somebody chose this in Admin. */
  notHere?: true;
}
/** A package that comes close, and what is wrong with it. */
export interface Hint { code: string; name: string; costCents: number | null; why: string }
export const isChoice = (c: Choice | NoChoice): c is Choice => 'code' in c;

// ─── Countries ──────────────────────────────────────────────────────────────

const english = new Intl.DisplayNames('en', { type: 'region' });
const plain = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/^the /, '').replace(/[^a-z]+/g, ' ').trim();
const CODES = new Map<string, string>(PARTS.flatMap((p) => p.codes).map((c) => [plain(english.of(c.toUpperCase())!), c.toUpperCase()]));
for (const [name, code] of Object.entries({
  uae: 'AE', emirates: 'AE', uk: 'GB', 'great britain': 'GB', england: 'GB', usa: 'US', 'united states of america': 'US', america: 'US', ksa: 'SA', turkey: 'TR', 'czech republic': 'CZ',
  'hong kong': 'HK', macau: 'MO', macao: 'MO', 'ivory coast': 'CI', palestine: 'PS', holland: 'NL', korea: 'KR', 'republic of korea': 'KR', bosnia: 'BA', burma: 'MM', swaziland: 'SZ',
  'cape verde': 'CV', 'east timor': 'TL', 'democratic republic of the congo': 'CD', 'republic of the congo': 'CG', 'vatican city': 'VA', macedonia: 'MK', 'russian federation': 'RU', 'viet nam': 'VN'
})) CODES.set(name, code);

/** The two letters of a country, from its name or its flag on the site. */
export function countryCode(name: string, flag = ''): string {
  const letters = [...flag].map((c) => c.codePointAt(0)! - 0x1f1e6);
  if (letters.length === 2 && letters.every((n) => n >= 0 && n < 26)) return String.fromCharCode(...letters.map((n) => n + 65));
  return CODES.get(plain(name)) ?? '';
}
export const nameOf = (code: string): string => {
  try { return english.of(code) ?? code; } catch { return code; }
};

/** Where a plan has to work. `unknown` holds names that no country has. */
export async function whereItWorks(plan: ApiPlan): Promise<{ codes: string[]; unknown: string[] }> {
  const site = await listCountries(false);
  const named = plan.countries.length ? plan.countries.map((name) => ({ name, flag: site.find((c) => c.name === name)?.flag ?? '' })) : plan.coverage === 'global' ? site : [];
  // Without a list, a local plan is for home.
  if (!named.length) return plan.coverage === 'regional' ? { codes: [], unknown: ['a region without countries'] } : { codes: [loadGeoConfig().primaryCountry], unknown: [] };
  const found = named.map((c) => ({ name: c.name, code: countryCode(c.name, c.flag) }));
  return { codes: [...new Set(found.map((c) => c.code).filter(Boolean))], unknown: found.filter((c) => !c.code).map((c) => c.name) };
}

// ─── What each supplier sells ───────────────────────────────────────────────

export interface Package extends Omit<SupplierPlan, 'cost'> { costCents: number | null; currency: string; gone: boolean }
const readRow = (r: Row): Package => ({
  code: String(r.code), name: String(r.name), dataMb: Number(r.data_mb), days: r.days === null ? null : Number(r.days), countries: String(r.countries).split(' ').filter(Boolean),
  region: String(r.region), networks: String(r.networks).split(', ').filter(Boolean), costCents: r.cost_cents === null ? null : Number(r.cost_cents), currency: String(r.currency),
  recurring: Number(r.recurring) === 1, note: String(r.note), gone: !!r.gone_at
});

/** A list that can be trusted. For the others, the plan's own code is all there is. */
export const hasList = (s: Seller): boolean => !!s.supplier?.plans && !s.supplier.unproven;

const lists = new Map<string, { at: string; items: Package[] }>();
/** When its list was last read, or null when it never was. */
export async function readAt(id: string): Promise<string | null> {
  const at = (await (await getDb()).execute({ sql: 'SELECT MAX(seen_at) AS at FROM telebey_supplier_packages WHERE supplier = ?', args: [id] })).rows[0]?.at;
  return at ? String(at) : null;
}
/** Its whole list, the smallest first. That can be thousands, so it is only read again when it changed. */
export async function packagesOf(id: string): Promise<Package[]> {
  const at = (await readAt(id)) ?? '';
  const kept = lists.get(id);
  if (kept?.at === at) return kept.items;
  const items = (await (await getDb()).execute({ sql: 'SELECT * FROM telebey_supplier_packages WHERE supplier = ? ORDER BY data_mb < 0, data_mb, days, name', args: [id] })).rows.map(readRow);
  lists.set(id, { at, items });
  return items;
}

const reading = new Map<string, Promise<boolean>>();
export const isReading = (id: string): boolean => reading.has(id);

/** Reads everything a supplier sells. What isn't there any more stays known as gone, so Admin can say so. */
export function readPackages(id: string): Promise<boolean> {
  const busy = reading.get(id);
  if (busy) return busy;
  const run = (async () => {
    const plans = (await listPlans(false)).filter((p) => p.kind !== 'homenet');
    const where = [loadGeoConfig().primaryCountry, ...(await Promise.all(plans.filter((p) => p.countries.length).map(whereItWorks))).flatMap((w) => w.codes)];
    const got = await inBackground(() => ask('plans', '', (s) => s.plans!([...new Set(where)]), '', id));
    // An empty list is no reason to forget everything.
    if (!got?.value.length) return false;
    const now = new Date().toISOString();
    const save: InStatement[] = got.value.slice(0, 20_000).map((p) => ({
      sql: `INSERT INTO telebey_supplier_packages (supplier, code, name, data_mb, days, countries, region, networks, cost_cents, currency, recurring, note, seen_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(supplier, code) DO UPDATE SET name = excluded.name, data_mb = excluded.data_mb, days = excluded.days, countries = excluded.countries, region = excluded.region,
          networks = excluded.networks, cost_cents = excluded.cost_cents, currency = excluded.currency, recurring = excluded.recurring, note = excluded.note, seen_at = excluded.seen_at, gone_at = NULL`,
      args: [
        id, p.code.slice(0, 200), p.name.slice(0, 200), Math.round(p.dataMb), p.days, p.countries.join(' '), (p.region ?? '').slice(0, 120), (p.networks ?? []).join(', ').slice(0, 300),
        p.cost ? Math.round(p.cost.cents) : null, (p.cost?.currency ?? '').slice(0, 8), p.recurring ? 1 : 0, (p.note ?? '').slice(0, 500), now
      ]
    }));
    save.push({ sql: 'UPDATE telebey_supplier_packages SET gone_at = ? WHERE supplier = ? AND seen_at < ? AND gone_at IS NULL', args: [now, id, now] });
    await (await getDb()).batch(save, 'write');
    return true;
  })().finally(() => reading.delete(id));
  reading.set(id, run);
  return run;
}

/** Reads the lists that are more than a day old. */
export async function readOldLists(): Promise<void> {
  await Promise.all(sellersNow().filter(hasList).map(async (s) => {
    const at = await readAt(s.id);
    if (!at || Date.now() - Date.parse(at) > 86_400_000) await readPackages(s.id);
  }));
}

// ─── The right package for a plan ───────────────────────────────────────────

/** Null when it takes longer than this. */
const inTime = <T>(work: Promise<T>, ms: number): Promise<T | null> => Promise.race([work, new Promise<null>((r) => setTimeout(r, ms, null).unref())]);

/** Somebody may get a bit more than they paid for, never less. Some count 1000 MB in a GB. */
const LEAST = 0.97;
const MOST = 1.1;
const EXTRA_DAYS = 5;
const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const size = (mb: number) => (mb < 0 ? 'unlimited data' : mb >= 1024 ? `${+(mb / 1024).toFixed(1)} GB` : `${mb} MB`);
const some = (codes: string[]) => (codes.length > 4 ? `${codes.slice(0, 4).map(nameOf).join(', ')} and ${codes.length - 4} more` : codes.map(nameOf).join(', '));

/** What this package costs us, in US cents. Some suppliers don't say, and then it is what somebody filled in. */
const saysCost = (p?: Package): p is Package & { costCents: number } => p?.costCents !== null && p?.costCents !== undefined && p.currency === 'USD';
const costOf = (plan: ApiPlan, id: string, p?: Package): number | null => (saysCost(p) ? p.costCents : (plan.supplierCosts[id] ?? null));

/** Why this package won't do, or nothing. */
function wrong(p: Package, need: { mb: number; days: number; codes: string[]; priceCents: number }, cost: number | null): string {
  if (need.mb < 0 ? p.dataMb >= 0 : p.dataMb < 0 || p.dataMb < need.mb * LEAST || p.dataMb > need.mb * MOST) return `It has ${size(p.dataMb)}`;
  if (p.days !== null && (p.days < need.days || p.days > need.days + EXTRA_DAYS)) return `It lasts ${p.days} days`;
  const missing = need.codes.filter((c) => !p.countries.includes(c));
  if (missing.length) return `It doesn’t work in ${some(missing)}`;
  if (p.recurring) return 'It goes on and on until somebody stops it';
  if (cost !== null && cost >= need.priceCents) return `It costs ${dollars(cost)} and you ask ${dollars(need.priceCents)}`;
  return '';
}

/**
 * The package of one supplier for a plan. For a renewal or a top-up `sim` is the line it goes on: then it has to last as long as that line does,
 * and to fit on that eSIM, which only the supplier knows.
 */
export async function packageFor(plan: ApiPlan, s: Seller, sim: ApiSim | null = null, askFits = true): Promise<Choice | NoChoice> {
  const no = (problem: string, hints: Hint[] = []): NoChoice => ({ supplier: s.id, problem, hints });
  const name = s.supplier?.name ?? s.id;
  if (!s.supplier) return no(s.problem);
  const own = plan.supplierCodes[s.id] ?? '';
  if (own === NOT_HERE) return { ...no('You chose not to buy this here.'), notHere: true };
  if (!hasList(s)) return { supplier: s.id, code: own || plan.code, name: own || plan.code, dataMb: plan.dataLimitMb, days: plan.validityDays, costCents: costOf(plan, s.id), saysCost: false, picked: !!own };

  const list = await packagesOf(s.id);
  if (own) {
    const p = list.find((x) => x.code === own);
    return { supplier: s.id, code: own, name: p?.name ?? own, dataMb: p?.dataMb ?? null, days: p?.days ?? null, costCents: costOf(plan, s.id, p), saysCost: saysCost(p), picked: true };
  }
  if (!list.length) return no(isReading(s.id) ? `${name}’s packages are being read right now.` : `${name}’s packages haven’t been read yet.`);

  // A top-up without a country of its own works where the line works.
  const line = sim && plan.kind === 'topup' && !plan.countries.length && sim.planId ? (await listPlans(true)).find((p) => p.id === sim.planId) : undefined;
  const { codes, unknown } = await whereItWorks(line ?? plan);
  if (unknown.length) return no(`Nobody knows where ${unknown.join(', ')} is. Change the countries of this plan, or pick a package yourself.`);
  const rest = sim?.expiresAt ? Math.max(1, Math.ceil((Date.parse(sim.expiresAt) - Date.now()) / 86_400_000)) : 30;
  const days = plan.validityDays > 0 ? plan.validityDays : rest;
  const need = { mb: plan.dataLimitMb, days, codes, priceCents: plan.priceCents };
  // A top-up of data only may last longer than the line.
  const loose = plan.validityDays <= 0;
  const looked = list.filter((p) => !p.gone).map((p) => {
    const cost = costOf(plan, s.id, p);
    const why = wrong(p, loose && p.days !== null && p.days > days ? { ...need, days: p.days } : need, cost);
    const off = need.mb < 0 ? 0 : Math.abs(p.dataMb - need.mb) / need.mb;
    return { p, cost, why, off: off + (p.days === null ? 1 : Math.abs(p.days - days) / 100) };
  });
  // Infinity minus Infinity is no number, and then the next one decides.
  let good = looked.filter((x) => !x.why).sort((a, b) =>
    (a.cost ?? Infinity) - (b.cost ?? Infinity) || a.off - b.off || a.p.countries.length - b.p.countries.length || a.p.code.localeCompare(b.p.code));
  if (good.length && sim && askFits && s.supplier.fits) {
    const regions = [...new Set(good.map((x) => x.p.region ?? '').filter(Boolean))];
    // When it doesn't say in time, just try: a package that doesn't fit is refused, and then nothing is paid.
    const fits = await inTime(s.supplier.fits(sim.iccid, codes, regions.slice(0, 3)).catch(() => null), 10_000);
    if (fits) good = good.filter((x) => fits.has(x.p.code));
    if (!good.length) return no(`None of ${name}’s packages for this plan can go on this eSIM.`);
  }
  if (good.length) {
    const { p, cost } = good[0];
    return { supplier: s.id, code: p.code, name: p.name, dataMb: p.dataMb, days: p.days, costCents: cost, saysCost: saysCost(p), picked: false };
  }
  // Close is what works in the most of its countries, and has about the same data and days.
  const close = looked.filter((x) => (need.mb < 0) === (x.p.dataMb < 0))
    .map((x) => ({ ...x, far: x.off + 3 * (codes.filter((c) => !x.p.countries.includes(c)).length / codes.length) }))
    .sort((a, b) => a.far - b.far).slice(0, 3)
    .map(({ p, cost, why }) => ({ code: p.code, name: p.name, costCents: cost, why }));
  return no(`${name} sells nothing with ${size(plan.dataLimitMb)} for ${days} days in ${some(codes)} for less than you ask.`, close);
}

export interface Found {
  code: string;
  name: string;
  data: string;
  days: number | null;
  where: string;
  costCents: number | null;
  note: string;
  /** Why it isn't the same as the plan, or nothing. */
  why: string;
}
/** What a supplier sells, to pick a package from by hand. The closest to the plan come first. */
export async function searchPackages(id: string, plan: ApiPlan | null, words: string, most = 40): Promise<{ items: Found[]; more: number }> {
  const asked = words.toLowerCase().split(/\s+/).filter(Boolean);
  const { codes } = plan ? await whereItWorks(plan) : { codes: [] };
  const found = (await packagesOf(id)).filter((p) => {
    if (p.gone) return false;
    const about = `${p.name} ${p.code} ${p.region} ${size(p.dataMb)} ${p.days ?? ''} ${p.countries.map(nameOf).join(' ')}`.toLowerCase();
    return asked.every((w) => about.includes(w));
  }).map((p) => {
    const cost = plan ? costOf(plan, id, p) : p.costCents;
    const missing = codes.filter((c) => !p.countries.includes(c)).length / (codes.length || 1);
    const off = !plan ? 0 : plan.dataLimitMb < 0 || p.dataMb < 0 ? ((plan.dataLimitMb < 0) === (p.dataMb < 0) ? 0 : 2) : Math.min(2, Math.abs(p.dataMb - plan.dataLimitMb) / (plan.dataLimitMb || 1));
    const days = plan?.validityDays && p.days !== null ? Math.min(1, Math.abs(p.days - plan.validityDays) / 30) : 0;
    return { p, cost, far: 3 * missing + off + days };
  }).sort((a, b) => a.far - b.far || (a.cost ?? 0) - (b.cost ?? 0));
  return {
    more: Math.max(0, found.length - most),
    items: found.slice(0, most).map(({ p, cost }) => ({
      code: p.code, name: p.name, data: size(p.dataMb), days: p.days, where: some(p.countries), costCents: cost, note: p.note ?? '',
      why: plan ? wrong(p, { mb: plan.dataLimitMb, days: plan.validityDays || (p.days ?? 30), codes, priceCents: plan.priceCents }, cost) : ''
    }))
  };
}

export type Buying = 'cheapest' | 'order';
/** Whether the cheapest supplier gets an order, or always the first one that has it. */
export async function buying(): Promise<Buying> {
  const row = (await (await getDb()).execute("SELECT value FROM telebey_meta WHERE key = 'supplier_choice'")).rows[0];
  return row?.value === 'order' ? 'order' : 'cheapest';
}
export async function setBuying(how: Buying): Promise<void> {
  await (await getDb()).execute({ sql: "INSERT INTO telebey_meta (key, value) VALUES ('supplier_choice', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", args: [how] });
}

/** Every seller that can deliver a plan, the best one first. */
export async function choicesFor(plan: ApiPlan): Promise<{ good: Choice[]; bad: NoChoice[] }> {
  const sellers = sellersNow();
  const found = await Promise.all(sellers.map((s) => packageFor(plan, s)));
  // The eSIMs of a test account work on no phone. They only count when there is nothing else.
  const live = sellers.some((s) => s.supplier && !s.supplier.test);
  const good = found.filter(isChoice).filter((c) => !live || !supplier(c.supplier)?.test);
  const place = new Map(sellers.map((s, n) => [s.id, n]));
  // One that doesn't say what it costs can't be compared.
  const cheapest = good.every((c) => c.costCents !== null) && (await buying()) === 'cheapest';
  good.sort((a, b) => (cheapest ? a.costCents! - b.costCents! : 0) || place.get(a.supplier)! - place.get(b.supplier)!);
  return { good, bad: found.filter((c): c is NoChoice => !isChoice(c)) };
}

export interface PlanRow {
  id: string;
  name: string;
  kind: ApiPlan['kind'];
  dataLabel: string;
  days: number;
  priceCents: number;
  /** In the order in which they get the order. */
  sellers: (Choice | NoChoice)[];
}

/** For Admin: what every plan becomes at every supplier. */
export async function planTable(): Promise<PlanRow[]> {
  const plans = (await listPlans(false)).filter((p) => p.kind !== 'homenet');
  const sold = plans.filter((p) => p.kind === 'plan');
  return Promise.all(plans.map(async (plan) => {
    const { good, bad } = await choicesFor(plan);
    const rest = sellersNow().filter((s) => ![...good, ...bad].some((c) => c.supplier === s.id)).map((s): NoChoice => ({ supplier: s.id, problem: 'Only a test account, so customers get theirs somewhere else.', hints: [] }));
    const row: PlanRow = { id: plan.id, name: plan.name, kind: plan.kind, dataLabel: plan.dataLabel, days: plan.validityDays, priceCents: plan.priceCents, sellers: [...good, ...bad, ...rest] };
    if (plan.kind !== 'topup' || plan.countries.length) return row;
    // It goes on lines with all kinds of plans, so it has to be there for each of them.
    row.sellers = await Promise.all(row.sellers.map(async (c) => {
      const seller = sellersNow().find((s) => s.id === c.supplier)!;
      if (isChoice(c) ? c.picked : c.notHere) return c;
      const each = await Promise.all(sold.map(async (p) => ({ name: p.name, found: await packageFor(plan, seller, { iccid: '', planId: p.id, expiresAt: null } as ApiSim, false) })));
      const missing = each.filter((e) => !isChoice(e.found)).map((e) => e.name);
      if (missing.length) return { supplier: c.supplier, problem: `Nothing fits on a line with ${missing.join(', ')}.`, hints: isChoice(c) ? [] : c.hints };
      return each.map((e) => e.found).filter(isChoice).sort((a, b) => (b.costCents ?? 0) - (a.costCents ?? 0))[0] ?? c;
    }));
    return row;
  }));
}
