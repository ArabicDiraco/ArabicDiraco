import { note } from '../securityLog';
import { getDb, type ApiPlan, type ApiSim } from '../telebeyStore';
import { ask, isOldTest, record, seemsDown, sellerOf, sellersNow, settle, supplier, supplierName, tell } from './index';
import { begin, change, purchase, type PurchaseRow } from './book';
import { choicesFor, hasList, isChoice, packageFor, readAt, type Choice } from './packages';
import { NotReady, reason, Refused, Unclear } from './refused';
import { hasAccount, settingsOf } from './settings';
import type { Money, NewEsim, Purchase, Supplier } from './types';

/**
 * Buying eSIMs and packages. What is bought once is never bought again: after an answer that isn't clear, the same supplier is asked what became
 * of it. Only when a supplier has certainly said no, the next one gets the order.
 */

// ─── What is in the wallets ─────────────────────────────────────────────────

const wallets = new Map<string, Money & { at: string }>();
export const walletOf = (id: string): (Money & { at: string }) | null => wallets.get(id) ?? null;
/** Said that the money is gone, for a supplier that doesn't tell how much there is. */
const empty = new Map<string, number>();
const LOW_CENTS = 2000;
export const lowMark = (id: string): number => (hasAccount(id) ? settingsOf(id).lowCents : undefined) ?? LOW_CENTS;
export const isEmpty = (id: string, costCents: number | null = null): boolean => {
  const w = wallets.get(id);
  return Date.now() - (empty.get(id) ?? 0) < 3_600_000 || (!!w && !supplier(id)?.test && w.cents < (costCents ?? 1));
};

async function noteEmpty(id: string): Promise<void> {
  empty.set(id, Date.now());
  await note('supplier.empty', { target: supplierName(id) });
}

const saidLow = new Map<string, number>();
/** Looks what is left everywhere, with every round of checks. Somebody hears it when it gets low, and once a day for as long as it is. */
export async function checkWallets(): Promise<void> {
  await Promise.all(sellersNow().map(async ({ id, supplier: s }) => {
    if (!s?.balance) return;
    const got = await ask('wallet', '', (x) => x.balance!(), '', id);
    if (!got) return;
    wallets.set(id, { ...got.value, at: new Date().toISOString() });
    empty.delete(id);
    if (s.test || got.value.cents >= lowMark(id)) return void saidLow.delete(id);
    if (Date.now() - (saidLow.get(id) ?? 0) < 86_400_000) return;
    saidLow.set(id, Date.now());
    await note('supplier.low', { target: s.name, details: { left: `${(got.value.cents / 100).toFixed(2)} ${got.value.currency}` } });
  }));
}

// ─── Buying ─────────────────────────────────────────────────────────────────

const OPEN = ['asked', 'unclear', 'waiting', 'bought'];
export const isOpen = (row: PurchaseRow): boolean => OPEN.includes(row.state);

const busy = new Map<string, Promise<unknown>>();
/** Two rounds at the same time mustn't both buy the same thing. */
function alone<T>(key: string, work: () => Promise<T>): Promise<T> {
  const run = (busy.get(key) ?? Promise.resolve()).then(work, work);
  const mine = run.catch(() => undefined).finally(() => { if (busy.get(key) === mine) busy.delete(key); });
  busy.set(key, mine);
  return run;
}

const purchaseOf = (row: PurchaseRow, again: boolean): Purchase => ({
  key: row.key, refusals: row.refusals, again, orderRef: row.orderRef, beforeCents: row.beforeCents, costCents: row.costCents, askedAt: row.askedAt,
  // When this can't be written down, nobody may take it for a no.
  keep: (what) => change(row.key, what).catch((err) => { throw new Unclear(reason(err)); })
});

type Outcome<T> = { got: T } | { no: string } | { stop: string };
/** One try at one supplier. `no` is certain, and after `stop` nobody else may be asked. */
async function tryAt<T>(row: PurchaseRow, again: boolean, work: (s: Supplier, p: Purchase) => Promise<T>): Promise<Outcome<T>> {
  const said = (err: unknown) => `${supplierName(row.supplier)}: ${reason(err)}`;
  let got: T;
  try {
    got = await tell(row.supplier, (s) => work(s, purchaseOf(row, again)));
  } catch (err) {
    if (err instanceof Unclear || err instanceof NotReady) {
      await change(row.key, { state: err instanceof NotReady ? 'waiting' : 'unclear', message: reason(err) });
      return { stop: said(err) };
    }
    // An earlier try that nobody can look up now stays open.
    if (again && !supplier(row.supplier)) return { stop: said(err) };
    await change(row.key, { state: 'refused', refusals: row.refusals + 1, message: reason(err) });
    if (err instanceof Refused && err.status === 402) await noteEmpty(row.supplier);
    return { no: said(err) };
  }
  await change(row.key, { state: 'bought', message: '' });
  empty.delete(row.supplier);
  return { got };
}

/** A purchase that began earlier and isn't finished. Only at that supplier, unless it was a test account that isn't connected any more. */
async function openOne(key: string): Promise<PurchaseRow | null> {
  const row = await purchase(key);
  if (!row || !isOpen(row)) return null;
  if (!isOldTest(row.supplier)) return row;
  await change(key, { state: 'refused' });
  return null;
}

export interface Got { supplier: string; esim: NewEsim }

/**
 * Buys one eSIM with this plan. Null when it didn't work out: then it is in the log, and the caller tries again later. `ref` is the order and its
 * line, and `key` says which one of them it is.
 */
export function buyEsim(plan: ApiPlan, orderId: string, ref: string, key: string): Promise<Got | null> {
  return alone(key, async () => {
    if ((await purchase(key))?.state === 'done') return null;
    const started = Date.now();
    const said: string[] = [];
    let at = '';
    const finish = async (row: PurchaseRow, esim: NewEsim): Promise<Got> => {
      await change(row.key, { iccid: esim.iccid });
      await settle('new eSIM', orderId, ref);
      await record({ action: 'new eSIM', target: orderId, ok: true, message: said.join(' '), ms: Date.now() - started, ref, at: row.supplier });
      return { supplier: row.supplier, esim };
    };
    const fail = async (): Promise<null> => {
      await record({ action: 'new eSIM', target: orderId, ok: false, message: said.join(' '), ms: Date.now() - started, ref, at });
      return null;
    };

    const open = await openOne(key);
    if (open) {
      at = open.supplier;
      const out = await tryAt(open, true, (s, p) => s.newEsim(open.code, p, open.dataMb ?? plan.dataLimitMb));
      if ('got' in out) return finish(open, out.got);
      said.push('no' in out ? out.no : out.stop);
      if ('stop' in out) return fail();
    }

    const { good, bad } = await choicesFor(plan);
    const first = (c: Choice) => (seemsDown(c.supplier) ? 2 : 0) + (isEmpty(c.supplier, c.costCents) ? 1 : 0);
    for (const c of [...good].sort((a, b) => first(a) - first(b))) {
      if (c.supplier === open?.supplier) continue;
      at = c.supplier;
      const row = await begin({ key, supplier: c.supplier, what: 'esim', code: c.code, dataMb: c.dataMb, iccid: '', costCents: c.costCents });
      const out = await tryAt(row, false, (s, p) => s.newEsim(c.code, p, c.dataMb ?? plan.dataLimitMb));
      if ('got' in out) return finish(row, out.got);
      said.push('no' in out ? out.no : out.stop);
      if ('stop' in out) return fail();
    }
    if (!good.length) said.push(...bad.map((b) => b.problem), 'Pick a package for this plan on the page Suppliers.');
    return fail();
  });
}

/** Puts a package on a line that is already there: a renewal or a top-up. False when it didn't work out, and then it is in the log. */
export function buyPackage(plan: ApiPlan, sim: ApiSim, what: 'renewal' | 'top-up', ref: string): Promise<boolean> {
  return alone(ref, async () => {
    if ((await purchase(ref))?.state === 'done') return true;
    const seller = await sellerOf(sim.iccid);
    if (!seller || isOldTest(seller.id)) return false;
    const started = Date.now();
    const step = { action: what, target: sim.iccid, ref, at: seller.id };
    const fail = async (message: string) => {
      await record({ ...step, ok: false, message, ms: Date.now() - started });
      return false;
    };
    if (!seller.supplier) return fail(`This line is from ${supplierName(seller.id)}. ${seller.problem}`);
    if (!seller.supplier.addPackage) return fail(`${seller.supplier.name} can’t add a package from here.`);

    const open = await openOne(ref);
    let row = open;
    if (!row) {
      const c = await packageFor(plan, seller, sim);
      if (!isChoice(c)) return fail(`${c.problem} Pick a package for this plan on the page Suppliers.`);
      row = await begin({ key: ref, supplier: seller.id, what: 'package', code: c.code, dataMb: c.dataMb, iccid: sim.iccid, costCents: c.costCents });
    }
    const { code } = row;
    const out = await tryAt(row, !!open, (s, p) => s.addPackage!(sim.iccid, code, p));
    if (!('got' in out)) return fail('no' in out ? out.no : out.stop);
    await change(ref, { state: 'done' });
    await settle(what, sim.iccid, ref);
    await record({ ...step, ok: true, ms: Date.now() - started });
    return true;
  });
}

/** The customer has it now. */
export const delivered = (key: string): Promise<void> => change(key, { state: 'done' });

/** Somebody looked at the supplier, and it wasn't bought there. So it may be bought again. */
export async function buyAgain(ref: string): Promise<void> {
  await (await getDb()).execute({ sql: "UPDATE telebey_purchases SET state = 'refused', refusals = refusals + 1 WHERE (key = ?1 OR substr(key, 1, length(?1) + 1) = ?1 || ':') AND state IN ('asked', 'unclear')", args: [ref] });
}

// ─── Before somebody pays ───────────────────────────────────────────────────

/**
 * Whether an eSIM with this plan can be bought. Yes as long as a list of packages was never read: then the order waits for that a moment. What a
 * supplier without a list has, nobody knows.
 */
export async function canBuy(plan: ApiPlan): Promise<boolean> {
  if ((await choicesFor(plan)).good.length) return true;
  for (const s of sellersNow().filter((x) => x.supplier && hasList(x))) if (!(await readAt(s.id))) return true;
  return false;
}
