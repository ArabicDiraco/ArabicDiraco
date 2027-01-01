import { randomBytes } from 'node:crypto';
import { tellNewLine } from './companyLine';
import { invalidateCache } from './fastCache';
import { homeGotSim, homeOrderGone } from './homes';
import { inTurn } from './inTurn';
import { lineLabel, notify } from './notices';
import { ownedBy, type Member } from './ownEmail';
import { refundCard } from './payments';
import { ask, dropStep, failedSteps, markTold, record, seemsDown, sellerOf, sellersNow, supplier, supplierFor, supplierName, supplierTodo, wasSeen, type FailedStep } from './supplier';
import { purchase, purchasesOf } from './supplier/book';
import { buyEsim, buyPackage, canBuy, delivered, isOpen } from './supplier/buy';
import { hasList, isChoice, packageFor, readAt } from './supplier/packages';
import type { SupplierLine } from './supplier/types';
import { notifyEsimActivationFailed } from './slack/client';
import { simChoices, type SimOffer } from '$lib/simChoice';
import { note } from './securityLog';
import { createMessage, deleteRequests } from './telebeySiteStore';
import { applyUsage, counterLimit, dataLeft, fromCounter } from './usage';
import {
  getDb,
  getOrder,
  getPlan,
  getSim,
  getSubscriber,
  listOrders,
  listPlans,
  listProfiles,
  listSims,
  logAudit,
  upsertSubscriber,
  type ApiOrder,
  type ApiOrderItem,
  type ApiPlan,
  type ApiSim,
  type SimType
} from './telebeyStore';
import { seal } from './vault';

/**
 * The life of a SIM, from the supplier's box to a working line:
 *
 *   stock → assigned → pending → active ⇄ blocked
 *
 * - stock     Imported in Admin, not sold.
 * - assigned  Belongs to a customer: their order was paid, or Admin handed it over. Or to a company, for one of its people or as a spare.
 * - pending   The customer asked to switch it on. Someone turns it on with the SIM supplier.
 * - active    Working.
 */

// Allocation reads then writes, so these jobs run one at a time in this process.
const oneAtATime = inTurn();

const nowIso = () => new Date().toISOString();

// ─── Importing the supplier's list ──────────────────────────────────────────

const COLUMNS: Record<string, string> = {
  iccid: 'iccid', simnumber: 'iccid', serial: 'iccid', serialnumber: 'iccid',
  imsi: 'imsi',
  msisdn: 'msisdn', phone: 'msisdn', phonenumber: 'msisdn', number: 'msisdn', mobile: 'msisdn',
  type: 'type', simtype: 'type',
  activationcode: 'code', lpa: 'code', qr: 'code', qrcode: 'code', esimcode: 'code',
  ki: 'k', k: 'k', opc: 'opc', apn: 'apn'
};

function splitRow(line: string, sep: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' && quoted && line[i + 1] === '"') { cell += '"'; i++; }
    else if (c === '"') quoted = !quoted;
    else if (c === sep && !quoted) { cells.push(cell.trim()); cell = ''; }
    else cell += c;
  }
  cells.push(cell.trim());
  return cells;
}

export interface ImportResult {
  added: number;
  skipped: { row: number; reason: string }[];
  ordersFilled: number;
}

export async function importSims(csv: string, defaultType: SimType, actor: string): Promise<ImportResult> {
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/);
  const first = lines.findIndex((l) => l.trim());
  if (first < 0) throw new Error('The list is empty.');
  const sep = [',', ';', '\t'].sort((a, b) => lines[first].split(b).length - lines[first].split(a).length)[0];
  const head = splitRow(lines[first], sep).map((h) => COLUMNS[h.toLowerCase().replace(/[^a-z]/g, '')] ?? '');
  if (!head.includes('iccid')) throw new Error('The first row must name the columns, and one of them must be “iccid”.');
  if (lines.length > 20_001) throw new Error('Import at most 20,000 SIMs at a time.');

  const db = await getDb();
  const result: ImportResult = { added: 0, skipped: [], ordersFilled: 0 };
  // With more than one supplier, whoever knows the number has it. That is found out when the line is used.
  const from = sellersNow().length === 1 ? sellersNow()[0].id : '';
  for (let i = first + 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const cells = splitRow(lines[i], sep);
    const v = Object.fromEntries(head.map((name, n) => [name, cells[n] ?? '']));
    const skip = (reason: string) => result.skipped.push({ row: i + 1, reason });

    const iccid = v.iccid.replace(/[\s-]/g, '').replace(/F$/i, '');
    const imsi = (v.imsi ?? '').replace(/\s/g, '');
    if (/e\+/i.test(iccid)) { skip('The spreadsheet rounded this ICCID. Format the column as text and export again.'); continue; }
    if (!/^89\d{16,18}$/.test(iccid)) { skip('ICCID must be 18 to 20 digits and start with 89.'); continue; }
    if (imsi && !/^\d{14,15}$/.test(imsi)) { skip('IMSI must be 14 or 15 digits.'); continue; }

    const code = (v.code ?? '').replace(/^"|"$/g, '');
    const typeText = (v.type ?? '').toLowerCase();
    const type: SimType = typeText ? (/^e-?sim|digital/.test(typeText) ? 'esim' : 'physical') : code ? 'esim' : defaultType;
    if (type === 'esim' && !/^LPA:1\$[^$\s]+\$\S+$/i.test(code)) { skip('An eSIM needs its activation code, starting with LPA:1$.'); continue; }

    const k = (v.k ?? '').replace(/\s/g, '');
    const opc = (v.opc ?? '').replace(/\s/g, '');
    const hasKeys = !!k || !!opc;
    if (hasKeys && !(imsi && /^[0-9a-f]{32}$/i.test(k) && /^[0-9a-f]{32}$/i.test(opc))) {
      skip('K and OPc must both be 32 hex characters, with an IMSI.');
      continue;
    }

    const now = nowIso();
    const res = await db.execute({
      sql: `INSERT OR IGNORE INTO telebey_sims
        (id, user_id, user_email, user_name, iccid, imsi, msisdn, status, data_used_mb, plan_id, apn, sim_type, activation_code, created_at, updated_at, supplier)
        VALUES (?, NULL, '', '', ?, ?, ?, 'stock', 0, NULL, ?, ?, ?, ?, ?, ?)`,
      args: [
        `sim-${randomBytes(8).toString('hex')}`, iccid, imsi || `none:${iccid}`,
        (v.msisdn ?? '').replace(/\D/g, ''), v.apn || 'internet', type, type === 'esim' ? seal('esim codes', code, iccid) : '', now, now, from
      ]
    });
    if (res.rowsAffected === 0) { skip('Already imported.'); continue; }
    result.added++;
    // Only a network that runs its own core has these keys. Barred until the line is switched on.
    if (hasKeys) {
      await upsertSubscriber({ imsi, k, opc, msisdn: (v.msisdn ?? '').replace(/\D/g, ''), apn: v.apn || 'internet', subscriberStatus: 1 }, actor);
    }
  }

  await logAudit(actor, 'IMPORT_SIMS', 'stock', `Imported ${result.added} SIMs, skipped ${result.skipped.length}`);
  if (result.added > 0) result.ordersFilled = await fillWaitingOrders(actor);
  return result;
}

/** Unsold SIMs of each kind. */
export async function stockCount(): Promise<Record<SimType, number>> {
  const db = await getDb();
  const res = await db.execute("SELECT sim_type, COUNT(*) AS c FROM telebey_sims WHERE status = 'stock' GROUP BY sim_type");
  const out: Record<SimType, number> = { physical: 0, esim: 0 };
  for (const r of res.rows) out[r.sim_type === 'esim' ? 'esim' : 'physical'] += Number(r.c);
  return out;
}

/**
 * What can be ordered now. A connected supplier makes eSIMs to order, for plans. Plastic cards can't be made to order,
 * so with a supplier they have to be in stock. Without one there is no limit: those orders wait until SIMs are imported.
 */
export async function simOffer(): Promise<SimOffer> {
  const stock = await stockCount();
  const connected = !!supplier();
  return { esims: stock.esim, esimsToOrder: connected, cards: connected ? stock.physical : null };
}

/** Refuses SIMs that nobody can deliver, before the customer pays for them. */
export async function checkSims(items: ApiOrderItem[], simType: SimType): Promise<void> {
  const offer = await simOffer();
  if (!offer.esimsToOrder) return;
  const plans = new Set((await listPlans(false)).map((p) => p.id));
  const count = (plan: boolean) => items.reduce((n, i) => n + (i.simType && plans.has(i.id) === plan ? i.quantity : 0), 0);
  if (count(true) + count(false) === 0) return;
  const can = simChoices(offer, count(true), count(false));
  if (simType === 'esim' ? !can.esim : !can.card) throw new Error(can.esim ? 'We’re out of SIM cards. Choose an eSIM.' : 'We’re out of these SIMs right now.');
  if (simType !== 'esim') return;
  const { rows } = await (await getDb()).execute("SELECT plan_id, COUNT(*) AS c FROM telebey_sims WHERE status = 'stock' AND sim_type = 'esim' GROUP BY plan_id");
  const inStock = (id: string) => rows.reduce((n, r) => n + (r.plan_id === null || r.plan_id === id ? Number(r.c) : 0), 0);
  for (const item of items) {
    if (!item.simType || !plans.has(item.id) || inStock(item.id) >= item.quantity) continue;
    if (!(await canBuy((await getPlan(item.id))!))) throw new Error(`We can’t deliver ${item.productName} right now. Choose another plan.`);
  }
}

/** The same for a renewal or a top-up. A line from our own stock is looked after by hand, so that always works. */
export async function checkRenewal(plan: ApiPlan, sim: ApiSim): Promise<void> {
  const seller = await sellerOf(sim.iccid);
  if (!seller?.supplier || seller.supplier.limit || !hasList(seller) || !(await readAt(seller.id))) return;
  if (!isChoice(await packageFor(plan, seller, sim))) throw new Error('This plan can’t be added to this line right now. Choose another plan.');
}

// ─── Orders ─────────────────────────────────────────────────────────────────

const simsNeeded = (o: ApiOrder) => o.items.reduce((n, i) => n + (i.simType ? i.quantity : 0), 0);

/** Gives a paid order its SIMs, oldest stock first. Safe to call again when more stock arrives. */
async function allocate(order: ApiOrder, actor: string): Promise<void> {
  const db = await getDb();
  for (const item of order.items) {
    if (!item.simType) continue;
    const plan = await getPlan(item.id);
    const have = await db.execute({
      sql: 'SELECT COUNT(*) AS c FROM telebey_sims WHERE order_id = ? AND order_item = ?',
      args: [order.id, item.id]
    });
    for (let n = Number(have.rows[0].c); n < item.quantity; n++) {
      const now = nowIso();
      // A company says who each line is for. Whoever orders for themselves gets them all.
      const who = item.for ? { id: null, email: item.for[n]?.email ?? '', name: item.for[n]?.name ?? '' } : { id: order.userId, email: order.userEmail, name: order.userName };
      const [got] = (await db.execute({
        sql: `UPDATE telebey_sims SET status = 'assigned', user_id = ?, user_email = ?, user_name = ?, business_id = ?, plan_id = ?,
            service_name = ?, order_id = ?, order_item = ?, updated_at = ?
          WHERE id = (SELECT id FROM telebey_sims WHERE status = 'stock' AND sim_type = ? AND (plan_id IS NULL OR plan_id = ?)
            ORDER BY plan_id IS NULL, created_at, iccid LIMIT 1)
          RETURNING id`,
        args: [who.id, who.email, who.name, order.businessId, plan?.id ?? null, item.productName, order.id, item.id, now, item.simType, plan?.id ?? null]
      })).rows;
      if (!got) break;
      const sim = (await getSim(String(got.id)))!;
      if (plan?.kind === 'homenet') await applyProfile(sim, plan, actor);
      if (item.homeId) await homeGotSim(item.homeId, sim.id);
      if (item.for?.[n] && who.email !== order.userEmail.toLowerCase()) await tellNewLine(sim);
    }
  }

  const given = await simsForOrder(order.id);
  if (given.length) await logAudit(actor, 'ALLOCATE_SIMS', order.id, `${given.length} of ${simsNeeded(order)} SIMs allocated`);
  if (given.length >= simsNeeded(order)) await forgetPeople(order);
  // Nothing to post means nothing left to do once the eSIMs and renewals are in place.
  const nothingToPost = order.items.every((i) => i.simType === 'esim' || i.renewSimId);
  if (nothingToPost && given.length >= simsNeeded(order)) await setStatus(order.id, 'paid', 'fulfilled', actor);
}

/** Who gets which line is on the lines now, so the order doesn't have to know it any more. */
async function forgetPeople(order: ApiOrder): Promise<void> {
  if (!order.items.some((i) => i.for)) return;
  const items = order.items.map(({ for: _, ...item }) => item);
  await (await getDb()).execute({ sql: 'UPDATE telebey_orders SET items_json = ? WHERE id = ?', args: [JSON.stringify(items), order.id] });
}

/** A HomeNet package has its own speed on the network. Null puts a SIM back to what every phone gets. */
async function applyProfile(sim: ApiSim, plan: ApiPlan | null, actor: string): Promise<void> {
  const own = plan?.profileId ? (await listProfiles()).find((p) => p.id === plan.profileId) : null;
  const apn = own?.apn || 'internet';
  await (await getDb()).execute({ sql: 'UPDATE telebey_sims SET apn = ? WHERE id = ?', args: [apn, sim.id] });
  if (!(await getSubscriber(sim.imsi))) return; // not a SIM of our own core
  await upsertSubscriber(
    {
      imsi: sim.imsi, apn, sliceSst: own?.sliceSst ?? 1, sliceSd: own?.sliceSd ?? '', qosIndex: own?.qosIndex ?? 9, arpPriority: own?.arpPriority ?? 8,
      ambrDlValue: own?.ambrDlValue ?? 1, ambrDlUnit: own?.ambrDlUnit ?? 3, ambrUlValue: own?.ambrUlValue ?? 1, ambrUlUnit: own?.ambrUlUnit ?? 3, profileName: own?.title ?? '5G Standard eMBB'
    },
    actor
  );
}

export async function simsForOrder(orderId: string): Promise<ApiSim[]> {
  return (await listSims()).filter((s) => s.orderId === orderId);
}

async function setStatus(id: string, from: ApiOrder['status'], to: ApiOrder['status'], actor: string): Promise<boolean> {
  const db = await getDb();
  const res = await db.execute({ sql: 'UPDATE telebey_orders SET status = ? WHERE id = ? AND status = ?', args: [to, id, from] });
  if (res.rowsAffected) await logAudit(actor, 'UPDATE_ORDER', id, `Order ${id} marked ${to}`);
  return res.rowsAffected > 0;
}

function addDays(from: number, days: number): string {
  return new Date(from + days * 86_400_000).toISOString();
}

/** Records the payment once, then allocates SIMs and applies renewals. */
export async function markPaid(id: string, actor: string, paymentRef = ''): Promise<ApiOrder | null> {
  let isNew = false;
  const order = await oneAtATime(async () => {
    const order = await getOrder(id);
    if (!order) return null;
    if (!(await setStatus(id, 'processing', 'paid', actor))) return order;
    isNew = true;
    const db = await getDb();
    if (paymentRef) await db.execute({ sql: 'UPDATE telebey_orders SET payment_ref = ? WHERE id = ?', args: [paymentRef, id] });

    for (const item of order.items) {
      if (!item.renewSimId) continue;
      const [sim, plan] = await Promise.all([getSim(item.renewSimId), getPlan(item.id)]);
      if (!sim || !plan) continue;
      const start = Math.max(Date.now(), sim.expiresAt ? Date.parse(sim.expiresAt) : 0);
      if (item.topUp) {
        await db.execute({
          sql: 'UPDATE telebey_sims SET extra_mb = extra_mb + ?, supplier_limit_mb = NULL, expires_at = ?, updated_at = ? WHERE id = ?',
          args: [Math.max(0, plan.dataLimitMb), plan.validityDays > 0 ? addDays(start, plan.validityDays) : sim.expiresAt, nowIso(), sim.id]
        });
        await logAudit(actor, 'TOP_UP_SIM', sim.id, `Topped up ${sim.iccid} with ${plan.name}`);
        continue;
      }
      await db.execute({
        sql: 'UPDATE telebey_sims SET plan_id = ?, service_name = ?, data_used_mb = 0, usage_at = NULL, extra_mb = 0, supplier_limit_mb = NULL, expires_at = ?, updated_at = ? WHERE id = ?',
        args: [plan.id, plan.name, addDays(start, plan.validityDays), nowIso(), sim.id]
      });
      if (plan.kind === 'homenet') await applyProfile(sim, plan, actor);
      await logAudit(actor, 'RENEW_SIM', sim.id, `Renewed ${sim.iccid} on ${plan.name}`);
    }
    await allocate(order, actor);
    return getOrder(id);
  });
  if (!order || !isNew) return order;
  await notify(order, 'paid', { order: order.id }, `paid:${order.id}`);
  await orderFromSupplier(order, actor);
  return getOrder(id);
}

const stepOf = (item: ApiOrderItem) => (item.topUp ? 'top-up' : item.renewSimId ? 'renewal' : 'new eSIM');
/** What a step at the supplier is for. A company can renew many lines with one plan in one order. */
const refOf = (order: ApiOrder, item: ApiOrderItem) => [order.id, item.id, ...(item.renewSimId ? [item.renewSimId] : [])].join(':');

/**
 * Passes renewals and top-ups on, and buys eSIMs the stock doesn't have. What fails is listed in Admin under Suppliers, and tried again soon and
 * then with every check: `only` is that step. False when something still has to be done.
 */
async function orderFromSupplier(order: ApiOrder, actor: string, only?: FailedStep): Promise<boolean> {
  let done = true;
  for (const item of order.items) {
    const what = stepOf(item);
    const ref = refOf(order, item);
    if (only && only.action !== what) continue;
    if (only && only.ref !== ref && !(item.renewSimId && only.ref === `${order.id}:${item.id}`)) continue;
    const plan = item.renewSimId || item.simType === 'esim' ? await getPlan(item.id) : null;
    if (!plan) continue;
    if (item.renewSimId) {
      const sim = await getSim(item.renewSimId);
      if (!sim || (only?.target && only.target !== sim.iccid)) continue;
      const worked = (await supplierFor(sim.iccid))?.limit ? await keepToPlan(sim.id, what, ref) : await buyPackage(plan, sim, what === 'renewal' ? 'renewal' : 'top-up', ref);
      if (!worked) done = false;
      // Written down before each line had a name of its own in here.
      else if (only && only.ref !== ref) await dropStep(only);
      continue;
    }
    // Then somebody imports the SIMs by hand.
    if (!supplier()) continue;
    const have = (await simsForOrder(order.id)).filter((s) => s.planId === plan.id && s.simType === 'esim').length;
    if (only && have >= item.quantity) await dropStep(only);
    // What was begun comes first, because it may have been bought already.
    const before = await purchasesOf(ref);
    const begun = before.filter(isOpen).map((p) => p.key);
    const free = Array.from({ length: item.quantity }, (_, n) => `${ref}:${n}`).filter((key) => !before.some((p) => p.key === key && p.state !== 'refused'));
    for (const key of [...begun, ...free].slice(0, Math.max(0, item.quantity - have))) {
      const got = await buyEsim(plan, order.id, ref, key);
      if (!got) {
        // It can also be that another round just did it.
        if ((await purchase(key))?.state === 'done') continue;
        done = false;
        if (!only) {
          void notifyEsimActivationFailed({ orderId: order.id, error: `No supplier gave a new eSIM for ${plan.name} yet. It is tried again by itself.` })
            .catch((err) => console.error('[slack]', err));
        }
        break;
      }
      const { iccid, activationCode, imsi, msisdn, apn } = got.esim;
      // In one turn, so no other order can take it in between.
      await oneAtATime(async () => {
        const now = nowIso();
        const { rowsAffected } = await (await getDb()).execute({
          sql: `INSERT OR IGNORE INTO telebey_sims
            (id, user_id, user_email, user_name, iccid, imsi, msisdn, status, data_used_mb, plan_id, apn, sim_type, activation_code, created_at, updated_at, supplier)
            VALUES (?, NULL, '', '', ?, ?, ?, 'stock', 0, ?, ?, 'esim', ?, ?, ?, ?)`,
          // It came with this package, so it can only go to somebody who paid for that.
          args: [`sim-${randomBytes(8).toString('hex')}`, iccid, imsi || `none:${iccid}`, (msisdn ?? '').replace(/\D/g, ''), plan.id, apn ?? '', seal('esim codes', activationCode, iccid), now, now, got.supplier]
        });
        await delivered(key);
        const there = rowsAffected ? null : await getSim(iccid);
        if (there && there.status !== 'stock' && there.orderId !== order.id) {
          const message = `${supplierName(got.supplier)} gave eSIM ${iccid}, and that one is already here. A test account can do that. Otherwise ask them for another one, and import it on the page SIMs.`;
          await record({ action: what, target: order.id, ok: false, message, ms: 0, ref, at: got.supplier });
        }
        const latest = await getOrder(order.id);
        if (latest?.status === 'paid') await allocate(latest, actor);
      });
    }
  }
  if (!done) trySoon();
  return done;
}

const SOON = [1, 3, 8, 20];
let soon: { timer: NodeJS.Timeout; at: number } | null = null;
let failedInARow = 0;
/** A customer waits, so what failed goes again within minutes and not with the next round of checks. At once when somebody just put it right. */
export function trySoon(minutes = SOON[Math.min(failedInARow, SOON.length - 1)]): void {
  const at = Date.now() + minutes * 60_000;
  if (soon && soon.at <= at) return;
  clearTimeout(soon?.timer);
  const timer = setTimeout(async () => {
    soon = null;
    failedInARow++;
    await tryAgain().catch((err) => console.error('[supplier]', err));
    if (!soon) failedInARow = 0;
  }, minutes * 60_000).unref();
  soon = { timer, at };
}

const TRY_FOR = 2 * 86_400_000;
const BUYING = ['new eSIM', 'renewal', 'top-up'];
/** After this long somebody hears that a customer paid and is still waiting. */
const TELL_AFTER = 30 * 60_000;
const tryingAgain = inTurn();
/**
 * Does the steps again that failed at a supplier, because it was down for a moment, say. Nothing is bought twice, see supplier/buy.ts. After two
 * days it is up to a person. It also picks up what was paid for just before the server stopped, or before a supplier was connected.
 */
export const tryAgain = (): Promise<void> => tryingAgain(async () => {
  for (const step of await failedSteps()) {
    const buying = BUYING.includes(step.action);
    const seller = step.action === 'new eSIM' ? null : await sellerOf(step.target);
    const s = seller?.supplier;
    // It stops by itself when its plan is over, and until then somebody has to do it there.
    const waitsForEnd = step.action === 'block' && !!s?.cantBlock;
    if (Date.now() - Date.parse(step.createdAt) > TRY_FOR && !waitsForEnd) continue;
    // Nobody knows whether a supplier without documents keeps to its key.
    if (step.action === 'new eSIM' ? !supplier() : !s || s.unproven || seemsDown(seller!.id)) continue;
    if (buying) {
      if (!step.ref) continue; // from before this was kept
      const order = await getOrder(step.ref.split(':')[0]);
      if (order?.status === 'paid' || (order?.status === 'fulfilled' && step.action !== 'new eSIM')) {
        if (!(await orderFromSupplier(order, 'system', step)) && !step.told && Date.now() - Date.parse(step.createdAt) > TELL_AFTER) {
          await note('supplier.failed', { target: order.id, details: { step: step.action, why: (await failedSteps()).find((f) => f.id === step.id)?.message ?? step.message } });
          await markTold(step.id);
        }
      } else await dropStep(step);
      continue;
    }
    const sim = await getSim(step.target);
    if (waitsForEnd && sim?.expiresAt && Date.parse(sim.expiresAt) < Date.now()) await dropStep(step);
    else if (step.action === 'block' && sim?.status === 'blocked') await ask('block', sim.iccid, (s) => s.setBlocked(sim.iccid, true));
    else if (step.action === 'unblock' && sim && sim.status !== 'blocked') await unblockThere(sim);
    else if (step.action === 'activation' && sim?.status === 'pending') await activateThere(sim);
    else await dropStep(step);
  }
  if (supplier()) await catchUp();
});

/** Paid orders that nobody ever ordered anything for. */
async function catchUp(): Promise<void> {
  const open = new Set((await failedSteps()).map((s) => s.ref));
  const age = (o: ApiOrder) => Date.now() - Date.parse(o.createdAt);
  for (const order of (await listOrders()).filter((o) => (o.status === 'paid' || o.status === 'fulfilled') && !o.refundedCents && age(o) < 30 * 86_400_000).reverse()) {
    for (const item of order.items) {
      const ref = refOf(order, item);
      const wanted = item.renewSimId ? age(order) < TRY_FOR : item.simType === 'esim' && order.status === 'paid';
      if (!wanted || open.has(ref)) continue;
      const { tried, byHand } = await wasSeen(ref);
      if (byHand) continue;
      if (item.renewSimId) {
        const sim = await getSim(item.renewSimId);
        // A line that isn't from a supplier is looked after by hand.
        if (!sim?.supplier || (tried && !(await purchasesOf(ref)).some(isOpen))) continue;
      } else if ((await simsForOrder(order.id)).length >= simsNeeded(order)) continue;
      await orderFromSupplier(order, 'system', { id: '', action: stepOf(item), target: '', ref, at: '', message: '', createdAt: nowIso(), told: false });
    }
  }
}

/** Gives money back: on the card when Stripe took it, otherwise it records what somebody paid back by hand. */
export function refundOrder(id: string, cents: number, actor: string): Promise<ApiOrder | null> {
  return oneAtATime(async () => {
    const order = await getOrder(id);
    if (!order) return null;
    const most = order.totalCents - order.refundedCents;
    if (order.status === 'processing' || (order.status === 'cancelled' && !order.paymentRef)) throw new Error('This order was never paid.');
    if (!Number.isInteger(cents) || cents < 1 || cents > most) throw new Error(`Refund at most $${(most / 100).toFixed(2)}.`);
    const ref = order.paymentRef ? await refundCard(order.paymentRef, cents, `refund-${id}-${order.refundedCents}-${cents}`) : 'by hand';
    const db = await getDb();
    await db.execute({ sql: 'UPDATE telebey_orders SET refunded_cents = refunded_cents + ? WHERE id = ?', args: [cents, id] });
    const amount = `$${(cents / 100).toFixed(2)}`;
    await logAudit(actor, 'REFUND', id, `${amount} (${ref})`);
    await notify(order, 'refund', { amount, order: id }, `refund:${id}:${order.refundedCents}`);
    return getOrder(id);
  });
}

async function fillWaitingOrders(actor: string): Promise<number> {
  return oneAtATime(async () => {
    let filled = 0;
    const waiting = (await listOrders()).filter((o) => o.status === 'paid').reverse();
    for (const order of waiting) {
      const before = (await simsForOrder(order.id)).length;
      if (before >= simsNeeded(order)) continue;
      await allocate(order, actor);
      if ((await simsForOrder(order.id)).length > before) filled++;
    }
    return filled;
  });
}

export function markSent(id: string, tracking: string, actor: string): Promise<ApiOrder | null> {
  return oneAtATime(async () => {
    const order = await getOrder(id);
    if (!order) return null;
    if (order.status !== 'paid') throw new Error('Only a paid order can be sent.');
    const missing = simsNeeded(order) - (await simsForOrder(id)).length;
    if (missing > 0) throw new Error(`This order still needs ${missing} SIM${missing > 1 ? 's' : ''}. Import more stock first.`);
    const db = await getDb();
    await db.execute({ sql: 'UPDATE telebey_orders SET tracking = ? WHERE id = ?', args: [tracking.trim().slice(0, 200), id] });
    await setStatus(id, 'paid', 'fulfilled', actor);
    return getOrder(id);
  });
}

/**
 * Cancels an order. Products go back on sale unless they were already sent. A plastic SIM that
 * never left goes back to stock; one the customer may hold, or has the code for, is blocked.
 */
export async function cancelOrder(id: string, actor: string, unpaidOnly = false): Promise<ApiOrder | null> {
  const blocked: { iccid: string; used: boolean }[] = [];
  const cancelled = await oneAtATime(async () => {
    const order = await getOrder(id);
    if (!order) return null;
    if (order.status === 'cancelled') return order;
    if (unpaidOnly && order.status !== 'processing') throw new Error('This order is already paid. Message support to cancel it.');
    if (!(await setStatus(id, order.status, 'cancelled', actor))) throw new Error('This order just changed. Reload and try again.');

    const db = await getDb();
    if (order.stockTaken && order.status !== 'fulfilled') {
      for (const i of order.items) {
        if (!i.simType && !i.renewSimId) {
          await db.execute({ sql: 'UPDATE telebey_products SET stock = stock + ? WHERE id = ?', args: [i.quantity, i.id] });
        }
      }
      invalidateCache('products:');
    }
    for (const sim of await simsForOrder(id)) {
      if (sim.status === 'assigned' && sim.simType === 'physical' && order.status === 'paid') await returnToStock(sim);
      else if (sim.status !== 'blocked') {
        await setSimStatus(sim, 'blocked');
        blocked.push({ iccid: sim.iccid, used: sim.status === 'active' || sim.dataUsedMb > 0 });
      }
    }
    if (order.items.some((i) => i.homeId)) await homeOrderGone(id, order.status === 'fulfilled');
    await forgetPeople(order);
    return getOrder(id);
  });
  // The supplier knows nothing about orders. Without this the eSIM of a cancelled order goes on working.
  for (const { iccid, used } of blocked) {
    const s = await supplierFor(iccid);
    // Paid back means that it doesn't work either.
    if (!used && s?.refund && (await ask('refund', iccid, (x) => x.refund!(iccid)))) continue;
    await ask('block', iccid, (x) => x.setBlocked(iccid, true));
  }
  return cancelled;
}

/** Reserves products for a new order, or throws and leaves the shelves as they were. */
export async function takeProductStock(items: ApiOrder['items']): Promise<void> {
  const db = await getDb();
  const taken: ApiOrder['items'] = [];
  for (const i of items) {
    if (i.simType || i.renewSimId || i.id === 'delivery') continue;
    const res = await db.execute({
      sql: 'UPDATE telebey_products SET stock = stock - ? WHERE id = ? AND stock >= ?',
      args: [i.quantity, i.id, i.quantity]
    });
    if (res.rowsAffected === 0) {
      await releaseProductStock(taken);
      throw new Error(`${i.productName} just sold out.`);
    }
    taken.push(i);
  }
  if (taken.length) invalidateCache('products:');
}

export async function releaseProductStock(items: ApiOrder['items']): Promise<void> {
  const db = await getDb();
  for (const t of items) {
    if (t.simType || t.renewSimId || t.id === 'delivery') continue;
    await db.execute({ sql: 'UPDATE telebey_products SET stock = stock + ? WHERE id = ?', args: [t.quantity, t.id] });
  }
  invalidateCache('products:');
}

// ─── Single SIMs ────────────────────────────────────────────────────────────

async function setSimStatus(sim: ApiSim, status: ApiSim['status']): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute({ sql: 'UPDATE telebey_sims SET status = ?, updated_at = ? WHERE id = ?', args: [status, now, sim.id] });
  await db.execute({
    sql: 'UPDATE telebey_subscribers SET subscriber_status = ?, updated_at = ? WHERE imsi = ?',
    args: [status === 'active' ? 0 : 1, now, sim.imsi]
  });
}

async function returnToStock(sim: ApiSim): Promise<void> {
  const db = await getDb();
  if (sim.planId && (await getPlan(sim.planId))?.kind === 'homenet') await applyProfile(sim, null, 'system');
  await db.execute({
    sql: `UPDATE telebey_sims SET status = 'stock', user_id = NULL, user_email = '', user_name = '', business_id = NULL, plan_id = NULL,
      service_name = '', nickname = '', hidden_at = NULL, extra_mb = 0, supplier_limit_mb = NULL, reading_mb = NULL, stopped_at = NULL, usage_at = NULL,
      usage_source = '', country = '', network = '', order_id = NULL, order_item = NULL, updated_at = ? WHERE id = ?`,
    args: [nowIso(), sim.id]
  });
  // The next customer must not see this one's history.
  await db.execute({ sql: 'DELETE FROM telebey_usage WHERE sim_id = ?', args: [sim.id] });
}

async function switchOn(sim: ApiSim, actor: string): Promise<void> {
  const plan = sim.planId ? await getPlan(sim.planId) : null;
  const db = await getDb();
  await setSimStatus(sim, 'active');
  await db.execute({
    sql: 'UPDATE telebey_sims SET activated_at = ?, expires_at = ? WHERE id = ?',
    args: [nowIso(), plan ? addDays(Date.now(), plan.validityDays) : null, sim.id]
  });
  await logAudit(actor, 'ACTIVATE_SIM', sim.id, `Switched on ${sim.iccid}`);
  await notify(sim, 'activated', { line: lineLabel(sim) }, `activated:${sim.id}`, sim.id);
}

/** Some suppliers deliver SIMs that already work. Then nobody has to switch each one on. */
const simsArriveLive = () => process.env.SIMS_ARRIVE_ACTIVE === 'true';

export async function requestActivation(input: { simId?: string; iccid?: string }, user: Member): Promise<ApiSim> {
  const sim = await askToActivate(input, user);
  if (sim.status !== 'pending') return sim;
  const s = await supplierFor(sim.iccid);
  if (!(await activateThere(sim)) && s) {
    void notifyEsimActivationFailed({ iccid: sim.iccid, orderId: sim.orderId, error: `${s.name} didn’t switch it on. Admin says why, under Supplier.` })
      .catch((err) => console.error('[slack]', err));
  }
  return (await getSim(sim.id))!;
}

/** Asks the supplier to switch a line on. False when that failed. */
async function activateThere(sim: ApiSim): Promise<boolean> {
  const plan = sim.planId ? await getPlan(sim.planId) : null;
  const seller = await sellerOf(sim.iccid);
  const found = plan && seller ? await packageFor(plan, seller) : null;
  const code = found && isChoice(found) ? found.code : '';
  const done = await ask('activation', sim.iccid, (s) => s.activate(sim.iccid, code, plan?.dataLimitMb ?? 0));
  if (done?.value === 'active') await recordLine({ iccid: sim.iccid, status: 'active' });
  return !!done;
}

/** A line that is unblocked after its plan ended stays off. */
async function unblockThere(sim: ApiSim): Promise<void> {
  if (sim.status === 'active' && dataLeft(sim) === 0 && (await supplierFor(sim.iccid))?.limit) await keepToPlan(sim.id, 'unblock');
  else await ask('unblock', sim.iccid, (s) => s.setBlocked(sim.iccid, false));
}

function askToActivate(input: { simId?: string; iccid?: string }, user: Member): Promise<ApiSim> {
  return oneAtATime(async () => {
    const iccid = String(input.iccid ?? '').replace(/[\s-]/g, '').replace(/F$/i, '');
    const mine = await listSims(ownedBy(user));
    const sim = mine.find((s) => (input.simId ? s.id === input.simId : iccid !== '' && s.iccid === iccid));
    // The same answer for unknown and other people's SIMs, so numbers can't be guessed.
    if (!sim) throw new Error('We can’t find that SIM on your account. Check the number, or message support if you bought it in person.');
    if (sim.status === 'active') throw new Error('This SIM is already switched on.');
    if (sim.status === 'pending') throw new Error('We’re already switching this SIM on.');
    if (sim.status !== 'assigned') throw new Error('This SIM is blocked. Message support for help.');
    if (simsArriveLive()) await switchOn(sim, user.email);
    else {
      await setSimStatus(sim, 'pending');
      await logAudit(user.email, 'REQUEST_ACTIVATION', sim.id, `Customer asked to switch on ${sim.iccid}`);
    }
    return (await getSim(sim.id))!;
  });
}

/**
 * A lost or stolen SIM. It is blocked here at once, and support gets a message because the
 * SIM supplier has to be told as well. Only support can undo it, so whoever has the phone can't.
 */
export async function blockOwnSim(simId: string, user: Member & { displayName: string }): Promise<ApiSim> {
  return blockFor(user, 'I blocked this SIM because it is lost or stolen.', async () => (await listSims(ownedBy(user))).find((s) => s.id === simId));
}

/** The same for a line that a company pays, by somebody who runs that company. That is checked in business.ts. */
export async function blockBusinessSim(simId: string, businessId: string, user: Member & { displayName: string }): Promise<ApiSim> {
  return blockFor(user, 'I blocked this SIM of our company.', () => businessSim(simId, businessId));
}

const businessSim = async (simId: string, businessId: string) => {
  const sim = await getSim(simId);
  return sim?.id === simId && sim.businessId === businessId ? sim : undefined;
};

async function blockFor(user: Member & { displayName: string }, why: string, find: () => Promise<ApiSim | undefined>): Promise<ApiSim> {
  const sim = await oneAtATime(async () => {
    const sim = await find();
    if (!sim) throw new Error('That line isn’t on your account.');
    if (sim.status === 'blocked') return sim;
    await setSimStatus(sim, 'blocked');
    await logAudit(user.email, 'BLOCK_SIM', sim.id, `Customer blocked ${sim.iccid}`);
    await createMessage({
      user,
      name: user.displayName || user.email,
      email: user.email,
      subject: `Block SIM ending ${sim.iccid.slice(-4)}`,
      message: `${why} Please block it with the network too. SIM number: ${sim.iccid}${sim.msisdn ? `, phone number: +${sim.msisdn}` : ''}`
    });
    return (await getSim(sim.id))!;
  });
  await ask('block', sim.iccid, (s) => s.setBlocked(sim.iccid, true));
  return sim;
}

/**
 * Somebody else uses a company's line from now on, or nobody yet. Whoever had it doesn't see it any more, and the next one doesn't see
 * what they used.
 */
/** An eSIM that is in a phone stays there. A SIM card can go to another one. */
export const inPhone = (sim: ApiSim) => sim.simType === 'esim' && !!sim.activatedAt;

export function giveLine(simId: string, businessId: string, to: { email: string; name: string } | null, actor: string): Promise<ApiSim> {
  return oneAtATime(async () => {
    const sim = await businessSim(simId, businessId);
    if (!sim) throw new Error('That line isn’t on your account.');
    if ((to?.email ?? '') === sim.userEmail.toLowerCase()) return sim;
    if (to && sim.status === 'blocked') throw new Error('This line is blocked, so nobody can use it.');
    if (to && inPhone(sim)) throw new Error('This eSIM is already in a phone, so it can’t go to somebody else. Block it and order a new line.');
    const db = await getDb();
    await db.batch([
      { sql: "UPDATE telebey_sims SET user_id = NULL, user_email = ?, user_name = ?, nickname = '', hidden_at = NULL, updated_at = ? WHERE id = ?", args: [to?.email ?? '', to?.name ?? '', nowIso(), sim.id] },
      { sql: 'DELETE FROM telebey_usage WHERE sim_id = ?', args: [sim.id] }
    ], 'write');
    await logAudit(actor, 'GIVE_LINE', sim.id, `${sim.iccid} ${to ? 'went to somebody else' : 'has nobody now'}`);
    return (await getSim(sim.id))!;
  });
}

/** One of the member's own lines: a name for it, or off the page. Neither changes the SIM or the phone it is in. */
export function changeOwnLine(simId: string, change: { nickname?: string; hidden?: true }, user: Member): Promise<void> {
  return oneAtATime(async () => {
    const sim = (await listSims(ownedBy(user))).find((s) => s.id === simId);
    if (!sim) throw new Error('That line isn’t on your account.');
    const db = await getDb();
    if (change.hidden) {
      const runs = sim.status === 'pending' || (sim.status === 'active' && (!sim.expiresAt || Date.parse(sim.expiresAt) > Date.now()));
      if (runs || sim.status === 'assigned') throw new Error('This line still has a plan. You can remove it once the plan has ended or the SIM is blocked.');
      await db.execute({ sql: 'UPDATE telebey_sims SET hidden_at = ? WHERE id = ?', args: [nowIso(), sim.id] });
      await logAudit(user.email, 'HIDE_SIM', sim.id, `Customer removed ${sim.iccid} from their account`);
    } else {
      await db.execute({ sql: 'UPDATE telebey_sims SET nickname = ? WHERE id = ?', args: [String(change.nickname ?? '').replace(/\s+/g, ' ').trim().slice(0, 30), sim.id] });
    }
  });
}

/** Takes over what the supplier says about a line. Unknown SIM numbers are ignored. */
export function recordLine(line: SupplierLine): Promise<boolean> {
  return oneAtATime(async () => {
    const sim = await getSim(line.iccid);
    if (!sim || sim.iccid !== line.iccid || sim.status === 'stock') return false;
    if (sim.status === 'assigned') {
      if (sim.simType !== 'esim' || !(await supplierFor(sim.iccid))?.switchesOnItself) return false;
      if (line.status !== 'active') return true;
    }
    if (line.status === 'active' && (sim.status === 'pending' || sim.status === 'assigned')) await switchOn(sim, 'supplier');
    // Only a person can unblock. A line that Telebey stopped because its plan is over isn't blocked.
    if (line.status === 'blocked' && sim.status === 'active' && !sim.stoppedAt) await setSimStatus(sim, 'blocked');
    const db = await getDb();
    if (line.limitMb !== undefined) await db.execute({ sql: 'UPDATE telebey_sims SET supplier_limit_mb = ? WHERE id = ?', args: [Math.round(line.limitMb), sim.id] });
    const ends = Date.parse(line.expiresAt ?? '');
    if (Number.isFinite(ends)) await db.execute({ sql: 'UPDATE telebey_sims SET expires_at = ? WHERE id = ?', args: [new Date(ends).toISOString(), sim.id] });
    if (line.usedMb !== undefined || line.monthMb !== undefined) {
      const now = (await getSim(sim.id))!;
      const read = line.usedMb !== undefined ? { usedMb: line.usedMb } : fromCounter(now, line.monthMb!);
      await applyUsage(now, { ...read, source: 'supplier', country: line.country, network: line.network, at: line.measuredAt, days: line.days });
    }
    return true;
  });
}

/**
 * A supplier that bills by use goes on until it is told to stop. This keeps a line to what was paid for: no more data than its plan has left,
 * and nothing once the plan is over. False when the supplier couldn't be told.
 */
export async function keepToPlan(id: string, action = 'limit', ref = ''): Promise<boolean> {
  const stopped = async (at: string | null) => void (await (await getDb()).execute({ sql: 'UPDATE telebey_sims SET stopped_at = ? WHERE id = ?', args: [at, id] }));
  for (let n = 0; n < 3; n++) {
    const sim = await getSim(id);
    const most = sim?.status === 'active' && (await supplierFor(sim.iccid))?.limit ? counterLimit(sim) : null;
    if (!sim || most === null) return true;
    if (most === 0 && !sim.stoppedAt) await stopped(nowIso());
    if (!(await ask(action, sim.iccid, (s) => s.limit!(sim.iccid, most, !!sim.stoppedAt), ref))) return false;
    if (most !== 0 && sim.stoppedAt) await stopped(null);
    const now = await getSim(id);
    // Blocked in the meantime, because it was stolen, say. That has to win.
    if (now?.status === 'blocked') return !!(await ask('block', sim.iccid, (s) => s.setBlocked(sim.iccid, true)));
    // Somebody may have paid in the meantime.
    if (now?.status !== 'active' || counterLimit(now) === most) return true;
  }
  return true;
}

export async function manageSim(id: string, body: Record<string, unknown>, actor: string): Promise<ApiSim | null> {
  const sim = await manageHere(id, body, actor);
  if (sim && body.action === 'block') await ask('block', sim.iccid, (s) => s.setBlocked(sim.iccid, true));
  if (sim && body.action === 'unblock') await unblockThere(sim);
  return sim;
}

function manageHere(id: string, body: Record<string, unknown>, actor: string): Promise<ApiSim | null> {
  return oneAtATime(async () => {
    const sim = await getSim(id);
    if (!sim) return null;
    const db = await getDb();
    const action = String(body.action ?? 'edit');
    const text = (key: string, max = 200) => String(body[key] ?? '').trim().slice(0, max);

    if (action === 'assign') {
      if (sim.status !== 'stock') throw new Error('Only a SIM in stock can be given to a customer.');
      const email = text('userEmail').toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter the customer’s email, the one they sign in with.');
      const plan = await getPlan(text('planId'));
      if (!plan || plan.kind === 'topup') throw new Error('Choose a plan.');
      if (sim.planId && sim.planId !== plan.id) throw new Error(`This eSIM was bought with ${sim.planName ?? 'another plan'}, so it can only go out with that.`);
      await db.execute({
        sql: "UPDATE telebey_sims SET status = 'assigned', user_id = NULL, user_email = ?, user_name = ?, plan_id = ?, service_name = ?, updated_at = ? WHERE id = ?",
        args: [email, text('userName'), plan.id, plan.name, nowIso(), sim.id]
      });
    } else if (action === 'switch-on') {
      if (sim.status !== 'pending' && sim.status !== 'assigned') throw new Error('Only a SIM that belongs to a customer can be switched on.');
      await switchOn(sim, actor);
    } else if (action === 'block') {
      await setSimStatus(sim, 'blocked');
    } else if (action === 'unblock') {
      if (sim.status !== 'blocked') throw new Error('This SIM isn’t blocked.');
      await setSimStatus(sim, sim.activatedAt ? 'active' : sim.userEmail || sim.userId || sim.businessId ? 'assigned' : 'stock');
      await db.execute({ sql: 'UPDATE telebey_sims SET hidden_at = NULL WHERE id = ?', args: [sim.id] });
    } else if (action === 'restock') {
      if (sim.status !== 'assigned' || sim.orderId || sim.simType === 'esim') {
        throw new Error('Only a plastic SIM you handed over yourself, and that isn’t switched on, can go back to stock.');
      }
      await returnToStock(sim);
    } else if (action === 'edit') {
      if (body.planId && ((await getPlan(String(body.planId)))?.kind ?? 'topup') === 'topup') throw new Error('Choose a plan.');
      const used = body.dataUsedMb === undefined ? sim.dataUsedMb : Number(body.dataUsedMb);
      if (!Number.isFinite(used) || used < 0) throw new Error('Data used must be zero or more.');
      await db.execute({
        sql: 'UPDATE telebey_sims SET plan_id = ?, msisdn = ?, apn = ?, updated_at = ? WHERE id = ?',
        args: [
          body.planId === undefined ? sim.planId : text('planId') || null,
          body.msisdn === undefined ? sim.msisdn : text('msisdn').replace(/\D/g, ''),
          body.apn === undefined ? sim.apn : text('apn', 100),
          nowIso(), sim.id
        ]
      });
      if (Math.round(used) !== sim.dataUsedMb) {
        await applyUsage((await getSim(sim.id))!, { usedMb: used, counterMb: (await supplierFor(sim.iccid))?.limit ? (sim.readingMb ?? 0) : undefined, source: 'admin' });
      }
    } else throw new Error('Unknown action.');

    await logAudit(actor, 'UPDATE_SIM', sim.id, `${action} ${sim.iccid}`);
    return getSim(sim.id);
  });
}

/** What needs a person, for the Admin overview. */
export async function todo() {
  const [orders, sims, stock, supplierFailed, leaving, toCheck, homes, companies] = await Promise.all([
    listOrders(),
    listSims(),
    stockCount(),
    supplierTodo(),
    deleteRequests(),
    getDb().then((db) => db.execute("SELECT COUNT(DISTINCT order_id) AS c FROM telebey_payments WHERE problem <> ''")),
    getDb().then((db) => db.execute("SELECT COUNT(*) AS c FROM telebey_homes WHERE state = 'check'")),
    getDb().then((db) => db.execute("SELECT COUNT(*) AS c FROM telebey_businesses WHERE state = 'check'"))
  ]);
  const givenByOrder = new Map<string, number>();
  for (const s of sims) if (s.orderId) givenByOrder.set(s.orderId, (givenByOrder.get(s.orderId) ?? 0) + 1);
  const paid = orders.filter((o) => o.status === 'paid');
  const missing = (o: ApiOrder) => Math.max(0, simsNeeded(o) - (givenByOrder.get(o.id) ?? 0));
  return {
    unpaid: orders.filter((o) => o.status === 'processing').length,
    toSend: paid.filter((o) => missing(o) === 0).length,
    simsShort: paid.reduce((n, o) => n + missing(o), 0),
    toSwitchOn: sims.filter((s) => s.status === 'pending').length,
    supplierFailed,
    paymentsToCheck: Number(toCheck.rows[0].c),
    toDelete: leaving.length,
    homesToCheck: Number(homes.rows[0].c),
    companiesToCheck: Number(companies.rows[0].c),
    expired: sims.filter((s) => s.status === 'active' && s.expiresAt && Date.parse(s.expiresAt) < Date.now()).length,
    stock,
    // With a supplier connected, eSIMs are ordered when somebody pays. Nothing waits for our own stock then.
    needsStock: !stock.physical && !stock.esim && !supplier()
  };
}
