import { randomBytes } from 'node:crypto';
import type { InValue } from '@libsql/client';
import { countryDisplayName } from '@arabicdiraco/geo-guard';
import { alike } from '$lib/alike';
import { actingAdmin } from './acting';
import { myBusiness, roomFor } from './business';
import { findHomes, homesOf, listAreas, placeName, rowToHome, type Area, type Home, type HomeKind, type HomeReason, type HomeState } from './homes';
import { inTurn } from './inTurn';
import { notify, type NoticeKind } from './notices';
import { sellsIn } from './open';
import type { Member } from './ownEmail';
import { deliveryCents } from './payments';
import { oneLine } from './plain';
import { getRules } from './rules';
import { cancelOrder, releaseProductStock, simOffer, takeProductStock } from './simFlow';
import { listProducts } from './telebeySiteStore';
import { createOrder, getDb, getOrder, getSim, listPlans, listProfiles, logAudit, type ApiOrder, type ApiOrderItem } from './telebeyStore';

/**
 * HomeNet: 5G internet at one address. The site decides by itself whether an address can have it, with what Admin filled in: the areas
 * where it works, how many homes fit there, and the packages. Whoever gets a yes orders at once. Whoever doesn't waits in line and hears
 * it by itself. A person only looks when two customers ask for the same address.
 */

const DAY = 86_400_000;
/** After the last paid day. Until then somebody can still renew without losing their place. */
const LINE_GRACE = 30 * DAY;
/** Addresses that one account can have in line. */
const MOST_WAITING = 10;

// Deciding counts what others have, so it goes one at a time.
const oneAtATime = inTurn();
const run = async (sql: string, args: InValue[]) => (await getDb()).execute({ sql, args });
const actorOf = (user: Member) => user.email || user.id;

// ─── What is for sale ───────────────────────────────────────────────────────

export interface HomenetPackage {
  id: string;
  name: string;
  description: string;
  features: string[];
  priceCents: number;
  dataLabel: string;
  dataLimitMb: number;
  days: number;
  popular: boolean;
  /** As the network gives it: 1 is Kbps, 2 is Mbps, 3 is Gbps. Null when Admin chose no network profile. */
  speed: { down: number; downUnit: number; up: number; upUnit: number } | null;
}

/** Cheapest first. */
export async function homenetPackages(): Promise<HomenetPackage[]> {
  const [plans, profiles] = await Promise.all([listPlans(false), listProfiles()]);
  return plans
    .filter((p) => p.kind === 'homenet')
    .map((p) => {
      const net = profiles.find((x) => x.id === p.profileId);
      return {
        id: p.id, name: p.name, description: p.description, features: p.features, priceCents: p.priceCents, dataLabel: p.dataLabel, dataLimitMb: p.dataLimitMb, days: p.validityDays, popular: p.popular,
        speed: net ? { down: net.ambrDlValue, downUnit: net.ambrDlUnit, up: net.ambrUlValue, upUnit: net.ambrUlUnit } : null
      };
    })
    .sort((a, b) => a.priceCents - b.priceCents);
}

/** 5G routers from the shop, for whoever has none. */
export async function homenetRouters() {
  return (await listProducts(false))
    .filter((p) => p.category === 'Routers' && p.stock > 0)
    .map((p) => ({ id: p.id, name: p.name, description: p.description, priceCents: p.priceCents, image: p.image }));
}

// ─── The answer for an address ──────────────────────────────────────────────

export interface AddressAsk {
  country?: string;
  city?: string;
  areaId?: string;
  area?: string;
  kind?: HomeKind;
  building?: string;
  unit?: string;
  /** For the office of a company that they manage. */
  businessId?: string;
}

/** “Apt 1404”, “Flat 1404” and “1404” are the same door. */
const unitKey = (unit: string) => alike(unit).replace(/^(apartment|apt|flat|unit|villa|office|suite|number|no|شقة|فيلا|مكتب|رقم)(?=\d)/u, '');
const placeKey = (a: { country: string; city: string; area: string; building: string; unit: string }) =>
  [a.country, a.city, a.area, a.building].map(alike).concat(unitKey(a.unit)).join('|');

const findArea = (areas: Area[], a: { country: string; city: string; area: string }): Area | null => {
  const inCity = areas.filter((x) => x.country === a.country && alike(x.city) === alike(a.city));
  return inCity.find((x) => x.name && alike(x.name) === alike(a.area)) ?? inCity.find((x) => !x.name) ?? null;
};

/** One way to say whose it is: the company's, or else the member's own. */
const sameOwner = (a: Pick<Home, 'userId' | 'businessId'>, b: Pick<Home, 'userId' | 'businessId'>) => (a.businessId || b.businessId ? a.businessId === b.businessId : a.userId === b.userId);

type Answer = { state: HomeState; reason: HomeReason };

async function answerFor(home: Pick<Home, 'id' | 'place' | 'userId' | 'businessId'>, area: Area | null, onSale: boolean): Promise<Answer> {
  if (!area) return { state: 'waiting', reason: 'area' };
  if (area.status === 'closed') return { state: 'refused', reason: 'area' };
  if (area.status !== 'open' || !onSale) return { state: 'waiting', reason: 'soon' };
  const taken = await findHomes("place = ? AND id <> ? AND state IN ('approved', 'ordered', 'check')", [home.place, home.id]);
  if (taken.some((h) => !sameOwner(h, home))) return { state: 'check', reason: 'double' };
  if (area.homesMax !== null) {
    const used = Number((await run("SELECT COUNT(*) AS c FROM telebey_homes WHERE area_id = ? AND id <> ? AND state IN ('approved', 'ordered')", [area.id, home.id])).rows[0].c);
    if (used >= area.homesMax) return { state: 'waiting', reason: 'full' };
  }
  return { state: 'approved', reason: '' };
}

const onSale = async () => (await listPlans(false)).some((p) => p.kind === 'homenet');
const holdUntil = (days: number) => new Date(Date.now() + days * DAY).toISOString();

/** The packages and areas may have changed since they typed it, so what is chosen from a list is looked up again. */
async function readAddress(ask: AddressAsk) {
  const areas = await listAreas();
  const known = ask.areaId ? areas.find((a) => a.id === ask.areaId) : null;
  if (ask.areaId && !known) throw new Error('That area just changed. Choose it again.');
  const kind: HomeKind = ask.kind === 'villa' || ask.kind === 'office' ? ask.kind : 'apartment';
  const sells = sellsIn();
  const country = (known?.country ?? oneLine(ask.country, 2).toUpperCase()) || sells?.[0] || 'AE';
  const a = { kind, country, city: known?.city ?? oneLine(ask.city, 60), area: known?.name || oneLine(ask.area, 80), building: oneLine(ask.building, 100), unit: oneLine(ask.unit, 30) };
  if (!/^[A-Z]{2}$/.test(country) || (sells && !sells.includes(country))) throw new Error('HomeNet isn’t in that country.');
  if (alike(a.city).length < 2) throw new Error('Fill in your city.');
  if (alike(a.area).length < 2) throw new Error('Fill in your area, such as Al Barsha.');
  if (!alike(a.building)) throw new Error('Fill in the name or number of the building or villa.');
  if (kind === 'apartment' && !alike(a.unit)) throw new Error('Fill in the number of your apartment.');
  const area = known ?? findArea(areas, a);
  // Written the way we write it, because the router is sent there.
  return { address: area ? { ...a, city: area.city, area: area.name || a.area } : a, area };
}

/** Says yes, not yet or no to an address, and keeps a place when it is a yes. Asking again for the same address gives the same one. */
export function askForAddress(ask: AddressAsk, user: Member & { displayName: string }): Promise<Home> {
  return oneAtATime(async () => {
    const { address, area } = await readAddress(ask);
    const business = ask.businessId ? await myBusiness(user, ask.businessId) : null;
    if (business && business.state !== 'approved') throw new Error('Your company account isn’t open, so it can’t order yet.');
    const place = placeKey(address);
    const now = new Date().toISOString();
    const rules = await getRules();

    const theirs = business ? await findHomes("business_id = ? AND state <> 'ended'", [business.id]) : await findHomes("user_id = ? AND business_id IS NULL AND state <> 'ended'", [user.id]);
    const before = theirs.find((h) => h.place === place);
    // A person's decision stays, and so does a place that is already theirs.
    if (before && (before.state === 'approved' || before.state === 'ordered' || before.state === 'check' || before.reason === 'person')) return before;

    const id = before?.id ?? `home-${randomBytes(8).toString('hex')}`;
    const answer = await answerFor({ id, place, userId: user.id, businessId: business?.id ?? null }, area, await onSale());
    const others = theirs.filter((h) => h.id !== id);
    if (answer.state === 'approved' || answer.state === 'check') {
      const have = others.filter((h) => h.state === 'approved' || h.state === 'ordered' || h.state === 'check').length;
      if (business ? (await roomFor(business)) < 1 : have >= rules.homesPerAccount) throw new Error('That’s the most addresses for one account. Message us if you need more.');
    } else if (others.filter((h) => h.state === 'waiting' || h.state === 'refused').length >= MOST_WAITING) {
      throw new Error('That’s the most addresses for one account. Message us if you need more.');
    }

    const held = answer.state === 'approved' ? holdUntil(rules.holdDays) : null;
    if (before) {
      await run(
        'UPDATE telebey_homes SET kind = ?, area_id = ?, area = ?, building = ?, unit = ?, state = ?, reason = ?, held_until = ?, decided_by = ?, decided_at = ? WHERE id = ?',
        [address.kind, area?.id ?? null, address.area, address.building, address.unit, answer.state, answer.reason, held, 'system', now, id]
      );
    } else {
      await run(
        `INSERT INTO telebey_homes (id, user_id, user_email, user_name, business_id, kind, country, city, area_id, area, building, unit, place, state, reason, held_until, decided_by, decided_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'system', ?, ?)`,
        [id, user.id, user.email, user.displayName, business?.id ?? null, address.kind, address.country, address.city, area?.id ?? null, address.area, address.building, address.unit, place, answer.state, answer.reason, held, now, now]
      );
    }
    await logAudit(actorOf(user), 'HOMENET_ASK', id, `${answer.state}${answer.reason ? `, ${answer.reason}` : ''}`);
    return (await findHomes('id = ?', [id]))[0];
  });
}

// ─── Later on ───────────────────────────────────────────────────────────────

const NEWS: Partial<Record<HomeState, NoticeKind>> = { approved: 'homeReady', refused: 'homeNo' };

async function decide(home: Home, answer: Answer, by: string, holdDays: number): Promise<void> {
  const now = new Date().toISOString();
  const held = answer.state === 'approved' ? holdUntil(holdDays) : null;
  await run('UPDATE telebey_homes SET state = ?, reason = ?, held_until = ?, decided_by = ?, decided_at = ? WHERE id = ?', [answer.state, answer.reason, held, by, now, home.id]);
  const kind = NEWS[answer.state];
  if (kind && answer.state !== home.state) await notify(home, kind, held ? { date: held } : {}, `${kind}:${home.id}:${now}`);
}

/** Looks again at everybody who waits, whoever asked first goes first. Returns how many can order now. */
async function letIn(): Promise<number> {
  // Somebody else had the same address. When they are gone, nobody has to look any more.
  const waiting = await findHomes("state = 'waiting' OR (state = 'refused' AND reason = 'area') OR (state = 'check' AND reason = 'double') ORDER BY created_at", []);
  if (!waiting.length) return 0;
  const [areas, sale, rules] = [await listAreas(), await onSale(), await getRules()];
  let yes = 0;
  for (const home of waiting) {
    const area = areas.find((a) => a.id === home.areaId) ?? findArea(areas, home);
    const answer = await answerFor(home, area, sale);
    if (area && area.id !== home.areaId) await run('UPDATE telebey_homes SET area_id = ? WHERE id = ?', [area.id, home.id]);
    if (answer.state === home.state && answer.reason === home.reason) continue;
    await decide(home, answer, 'system', rules.holdDays);
    if (answer.state === 'approved') yes++;
  }
  return yes;
}
/** After Admin changed an area or a package, or when a place came free. */
export const lookAgain = (): Promise<number> => oneAtATime(letIn);

/** Every hour: ends what wasn't ordered in time, gives back places of lines that ended, and looks at who waits. */
export const tidyHomes = (): Promise<void> => oneAtATime(async () => {
  const now = new Date();
  for (const home of await findHomes("state = 'approved' AND held_until < ?", [now.toISOString()])) {
    await run("UPDATE telebey_homes SET state = 'ended', reason = 'held', held_until = NULL, decided_at = ? WHERE id = ? AND state = 'approved'", [now.toISOString(), home.id]);
    await notify(home, 'homeOver', {}, `homeOver:${home.id}:${home.heldUntil}`);
  }
  for (const home of await findHomes("state = 'ordered'", [])) {
    const [order, sim] = await Promise.all([home.orderId ? getOrder(home.orderId) : null, home.simId ? getSim(home.simId) : null]);
    if (!sim) {
      if (order && order.status !== 'cancelled') continue; // not paid or not packed yet
    } else if (sim.status !== 'stock' && !((sim.status === 'active' || sim.status === 'blocked') && sim.expiresAt && Date.parse(sim.expiresAt) < now.getTime() - LINE_GRACE)) continue;
    await run("UPDATE telebey_homes SET state = 'ended', reason = 'line', decided_at = ? WHERE id = ?", [now.toISOString(), home.id]);
  }
  // An address says where somebody lives. It stays a month when it never became a line, and three months after a line.
  const before = (days: number) => new Date(now.getTime() - days * DAY).toISOString();
  await run("DELETE FROM telebey_homes WHERE state = 'ended' AND ((sim_id IS NULL AND decided_at < ?) OR decided_at < ?)", [before(30), before(90)]);
  await letIn();
});

async function myHome(id: string, user: Member): Promise<Home> {
  const home = (await findHomes('id = ?', [String(id ?? '')]))[0];
  const mine = home && (home.businessId ? !!(await myBusiness(user, home.businessId).catch(() => null)) : home.userId === user.id);
  if (!mine) throw new Error('That address isn’t on your account.');
  return home;
}

/** They don't want it any more. A line has to end first. */
export function leaveHome(id: string, user: Member): Promise<void> {
  return oneAtATime(async () => {
    const home = await myHome(id, user);
    if (home.state === 'ordered') throw new Error('This address has an order or a line. Cancel the order first.');
    if (home.simId) return; // an address where they lived. Its line may still need it
    await run('DELETE FROM telebey_homes WHERE id = ?', [home.id]);
    await letIn();
  });
}

/** Moving house: the line of one address goes along to another one that got a yes. Same router, same SIM, same days. */
export function moveLine(toId: string, fromId: string, user: Member): Promise<void> {
  return oneAtATime(async () => {
    const [to, from] = [await myHome(toId, user), await myHome(fromId, user)];
    if (to.state !== 'approved') throw new Error('HomeNet can’t come to this address yet.');
    if (from.state !== 'ordered' || !from.simId || !sameOwner(from, to)) throw new Error('There’s no line at that address.');
    const now = new Date().toISOString();
    await (await getDb()).batch([
      { sql: "UPDATE telebey_homes SET state = 'ordered', reason = '', held_until = NULL, order_id = ?, sim_id = ?, decided_at = ? WHERE id = ?", args: [from.orderId, from.simId, now, to.id] },
      { sql: "UPDATE telebey_homes SET state = 'ended', reason = 'moved', order_id = NULL, sim_id = NULL, decided_at = ? WHERE id = ?", args: [now, from.id] },
      { sql: 'UPDATE telebey_sims SET nickname = ?, updated_at = ? WHERE id = ? AND nickname = ?', args: [placeName(to).slice(0, 30), now, from.simId, placeName(from).slice(0, 30)] }
    ], 'write');
    await logAudit(actorOf(user), 'HOMENET_MOVE', from.simId, `From ${from.id} to ${to.id}`);
    await letIn();
  });
}

// ─── Ordering ───────────────────────────────────────────────────────────────

export interface HomeOrder { homeId: string; planId: string; routerId?: string; name?: string; phone?: string; postcode?: string; totalCents: number }

/** The package, the SIM for the router, the router if they want one, and delivery to the address that was checked. */
export function orderHome(input: HomeOrder, user: Member & { displayName: string }): Promise<ApiOrder> {
  return oneAtATime(async () => {
    const home = await myHome(input.homeId, user);
    if (home.state === 'ordered' && home.orderId) {
      // The button pressed twice, or the page opened again.
      const order = await getOrder(home.orderId);
      if (order && order.status === 'processing' && order.items.some((i) => i.id === input.planId) && order.totalCents === input.totalCents) return order;
      if (order && order.status === 'processing') throw new Error('There’s already an order for this address. Pay it, or cancel it to choose something else.');
      throw new Error('This address already has HomeNet.');
    }
    if (home.state !== 'approved') throw new Error('HomeNet can’t come to this address yet.');

    const plan = (await listPlans(false)).find((p) => p.id === input.planId && p.kind === 'homenet');
    if (!plan) throw new Error('That package is no longer sold. Choose another one.');
    const router = input.routerId ? (await homenetRouters()).find((r) => r.id === input.routerId) : null;
    if (input.routerId && !router) throw new Error('That router just sold out. Choose another one.');
    const { cards } = await simOffer();
    if (cards !== null && cards < 1) throw new Error('We’re out of SIM cards for routers right now. Your place stays yours, so try again later.');
    const name = oneLine(input.name, 100) || user.displayName;
    const phone = oneLine(input.phone, 40);
    if (!name) throw new Error('Enter the name for delivery.');
    if (phone.replace(/\D/g, '').length < 6) throw new Error('Enter the phone number for delivery.');

    const shipping = { name, phone, address: [home.building, home.unit, home.area].filter(Boolean).join(', '), city: home.city, postcode: oneLine(input.postcode, 20), country: countryDisplayName(home.country) };
    const items: ApiOrderItem[] = [
      { id: plan.id, productName: plan.name, variantName: `${plan.dataLabel}, ${plan.validityDays} days`, unitPrice: plan.priceCents, quantity: 1, simType: 'physical', homeId: home.id }
    ];
    if (router) items.push({ id: router.id, productName: router.name, variantName: 'Routers', unitPrice: router.priceCents, quantity: 1, image: router.image });
    const delivery = deliveryCents();
    if (delivery !== null) items.push({ id: 'delivery', productName: 'Delivery', variantName: shipping.country, unitPrice: delivery, quantity: 1 });
    const total = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    if (input.totalCents !== total) throw new Error('A price has changed. Check the new total and order again.');

    await takeProductStock(items);
    let order: ApiOrder;
    try {
      order = await createOrder(
        { userId: user.id, userEmail: user.email, userName: user.displayName, items, status: 'processing', shipping, stockTaken: true, businessId: home.businessId },
        actorOf(user)
      );
    } catch (err) {
      await releaseProductStock(items);
      throw err;
    }
    try {
      await run("UPDATE telebey_homes SET state = 'ordered', held_until = NULL, order_id = ? WHERE id = ?", [order.id, home.id]);
    } catch (err) {
      await cancelOrder(order.id, 'system'); // or it could be ordered twice
      throw err;
    }
    return order;
  });
}

// ─── The customer's page ────────────────────────────────────────────────────

/** An address as its owner sees it, with where its order and line are. */
export async function homesForPage(user: Member, businessIds: string[]) {
  const homes = (await homesOf(user, businessIds)).filter((h) => !(h.state === 'ended' && h.reason !== 'held' && h.reason !== 'line'));
  return Promise.all(
    homes.map(async (h) => {
      const [order, sim] = await Promise.all([h.orderId ? getOrder(h.orderId) : null, h.simId ? getSim(h.simId) : null]);
      return {
        id: h.id, businessId: h.businessId, kind: h.kind, country: h.country, city: h.city, area: h.area, areaId: h.areaId, building: h.building, unit: h.unit,
        state: h.state, reason: h.reason, heldUntil: h.heldUntil, createdAt: h.createdAt,
        order: order && { id: order.id, status: order.status, totalCents: order.totalCents, tracking: order.tracking, hasRouter: order.items.some((i) => i.variantName === 'Routers') },
        line: sim && {
          id: sim.id, status: sim.status, planId: sim.planId, planName: sim.planName, expiresAt: sim.expiresAt, expired: !!sim.expiresAt && Date.parse(sim.expiresAt) < Date.now(),
          usedMb: sim.dataUsedMb, limitMb: sim.planDataLimitMb
        }
      };
    })
  );
}

// ─── Admin ──────────────────────────────────────────────────────────────────

export async function homenetForAdmin() {
  const [areas, homes, rules, packages, profiles] = await Promise.all([listAreas(), findHomes('1 = 1 ORDER BY created_at DESC', []), getRules(), homenetPackages(), listProfiles()]);
  const count = (id: string, ...states: HomeState[]) => homes.filter((h) => h.areaId === id && states.includes(h.state)).length;
  /** Where people wait that isn't on our list yet, the most wanted first. Written the way the first of them did. */
  const asked = new Map<string, { country: string; city: string; area: string; homes: number }>();
  for (const h of [...homes].reverse()) {
    if (h.state !== 'waiting' || h.areaId) continue;
    const key = [h.country, h.city, h.area].map(alike).join('|');
    const row = asked.get(key) ?? { country: h.country, city: h.city, area: h.area, homes: 0 };
    row.homes++;
    asked.set(key, row);
  }
  return {
    areas: areas.map((a) => ({ ...a, places: count(a.id, 'approved', 'ordered'), waiting: count(a.id, 'waiting') })),
    asked: [...asked.values()].sort((a, b) => b.homes - a.homes),
    homes, rules, packages, profiles,
    countries: sellsIn()
  };
}

export async function saveArea(input: { id?: string; country?: string; city?: string; name?: string; status?: string; homesMax?: number | null }, actor: string): Promise<void> {
  await oneAtATime(async () => {
    const all = await listAreas();
    const old = input.id ? all.find((a) => a.id === input.id) : null;
    if (input.id && !old) throw new Error('This area is gone. Reload the page.');
    const country = (input.country === undefined ? old?.country ?? '' : oneLine(input.country, 2)).toUpperCase();
    const city = input.city === undefined ? old?.city ?? '' : oneLine(input.city, 60);
    const name = input.name === undefined ? old?.name ?? '' : oneLine(input.name, 80);
    const status = (input.status ?? old?.status ?? 'soon') as Area['status'];
    const most = input.homesMax === undefined ? old?.homesMax ?? null : input.homesMax;
    if (!/^[A-Z]{2}$/.test(country)) throw new Error('Choose a country.');
    if (alike(city).length < 2) throw new Error('Fill in the city.');
    if (!['open', 'soon', 'closed'].includes(status)) throw new Error('Choose open, soon or closed.');
    if (most !== null && !(Number.isInteger(most) && most >= 0 && most <= 1_000_000)) throw new Error('The number of homes has to be a whole number.');
    if (all.some((a) => a.id !== old?.id && a.country === country && alike(a.city) === alike(city) && alike(a.name) === alike(name))) throw new Error('This area is already on the list.');
    const now = new Date().toISOString();
    if (old) await run('UPDATE telebey_areas SET country = ?, city = ?, name = ?, status = ?, homes_max = ?, updated_at = ? WHERE id = ?', [country, city, name, status, most, now, old.id]);
    else await run('INSERT INTO telebey_areas (id, country, city, name, status, homes_max, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [`area-${randomBytes(6).toString('hex')}`, country, city, name, status, most, now, now]);
    await logAudit(actor, 'HOMENET_AREA', `${city}${name ? `, ${name}` : ''}`, `${status}${most === null ? '' : `, room for ${most}`}`);
    await letIn();
  });
}

export async function removeArea(id: string, actor: string): Promise<void> {
  await oneAtATime(async () => {
    const area = (await listAreas()).find((a) => a.id === id);
    if (!area) return;
    if ((await findHomes("area_id = ? AND state IN ('approved', 'ordered')", [id])).length) throw new Error('Customers have a place here. Close the area instead, so nobody new comes in.');
    await run('UPDATE telebey_homes SET area_id = NULL WHERE area_id = ?', [id]);
    await run('DELETE FROM telebey_areas WHERE id = ?', [id]);
    await logAudit(actor, 'HOMENET_AREA', `${area.city}${area.name ? `, ${area.name}` : ''}`, 'removed');
    await letIn();
  });
}

/** “Barsha 2” is Al Barsha 2: everybody who typed it that way belongs to that area. */
export async function sameArea(typed: { country?: string; city?: string; area?: string }, areaId: string, actor: string): Promise<number> {
  return oneAtATime(async () => {
    const area = (await listAreas()).find((a) => a.id === areaId);
    if (!area) throw new Error('This area is gone. Reload the page.');
    const key = (h: { country: string; city: string; area: string }) => [h.country, h.city, h.area].map(alike).join('|');
    const wanted = key({ country: typed.country ?? '', city: typed.city ?? '', area: typed.area ?? '' });
    const homes = (await findHomes("area_id IS NULL AND state = 'waiting'", [])).filter((h) => key(h) === wanted);
    for (const h of homes) {
      const next = { ...h, city: area.city, area: area.name || h.area, country: area.country };
      await run('UPDATE telebey_homes SET area_id = ?, city = ?, area = ?, country = ?, place = ? WHERE id = ?', [area.id, next.city, next.area, next.country, placeKey(next), h.id]);
    }
    await logAudit(actor, 'HOMENET_AREA', `${area.city}${area.name ? `, ${area.name}` : ''}`, `${homes.length} addresses in ${typed.area ?? ''} belong here`);
    await letIn();
    return homes.length;
  });
}

/** A person decides instead of the site. */
export async function decideByHand(id: string, yes: boolean, actor: string): Promise<void> {
  await oneAtATime(async () => {
    const row = (await run('SELECT * FROM telebey_homes WHERE id = ?', [id])).rows[0];
    if (!row) throw new Error('This address is gone. Reload the page.');
    const home = rowToHome(row);
    if (home.state === 'ordered') throw new Error('This address already has an order.');
    if (yes && !(await onSale())) throw new Error('There’s no HomeNet package yet, so this customer couldn’t order. Make one first.');
    await decide(home, { state: yes ? 'approved' : 'refused', reason: 'person' }, actingAdmin()?.name ?? actor, (await getRules()).holdDays);
    await logAudit(actor, 'HOMENET_DECIDE', id, yes ? 'approved' : 'refused');
    if (!yes) await letIn();
  });
}
