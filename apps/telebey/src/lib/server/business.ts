import { createHash, randomBytes } from 'node:crypto';
import type { InValue, Row } from '@libsql/client';
import { alike } from '$lib/alike';
import { actingAdmin } from './acting';
import { companyInMail, tellNewLine } from './companyLine';
import { homesOfLines } from './homes';
import { inTurn } from './inTurn';
import { tooManyBy, TOO_MANY } from './limit';
import { mailOn } from './mail';
import { lineLabel, notify } from './notices';
import { sellsIn } from './open';
import type { Member } from './ownEmail';
import { deliveryCents } from './payments';
import { oneLine, plain } from './plain';
import { getRules } from './rules';
import { readShipping } from './shipping';
import { blockBusinessSim, checkRenewal, checkSims, giveLine, inPhone } from './simFlow';
import {
  createOrder, getDb, getPlan, listBusinessOrders, listBusinessSims, listPlans, logAudit, orderWithKey,
  type ApiOrder, type ApiOrderItem, type ApiSim
} from './telebeyStore';

/**
 * Companies that are our customer: one place where somebody orders and pays the lines of a whole team.
 *
 * The site decides by itself whether a company can start. It looks at the owner's address, at whether the numbers can be real, and
 * at whether the company isn't here already. It can't look in a government's register, so it doesn't say that it did. Everything
 * is paid in advance, so the only thing a made-up company can do is buy lines, and only as many as the rules allow.
 * A person looks when somebody signs up a company that is already here.
 */

export type BusinessState = 'approved' | 'check' | 'refused' | 'stopped' | 'closed';
export type BusinessRole = 'owner' | 'manager' | 'member';
export interface Business {
  id: string;
  name: string;
  country: string;
  registration: string;
  tax: string;
  address: string;
  city: string;
  /** The company's own domain, when the owner has a confirmed address there. */
  domain: string;
  state: BusinessState;
  /** `double`: this company is here already. `person`: somebody in Admin decided. */
  reason: '' | 'double' | 'person';
  /** How many lines Admin allows this one company. Null: what the rules say. */
  maxByHand: number | null;
  /** Written in Admin, for Admin. */
  note: string;
  decidedBy: string;
  decidedAt: string;
  createdAt: string;
}
export interface BusinessPerson { businessId: string; email: string; userId: string | null; name: string; role: BusinessRole; addedAt: string }

/** Lines in one order. */
export const MOST_LINES = 100;
/** Companies that one account can sign up. */
const MOST_COMPANIES = 3;

// Counting lines and adding some goes one at a time.
const oneAtATime = inTurn();
const run = async (sql: string, args: InValue[] = []) => (await getDb()).execute({ sql, args });
const actorOf = (user: Member) => user.email || user.id;
const manages = (role: BusinessRole) => role === 'owner' || role === 'manager';

const toBusiness = (r: Row): Business => ({
  id: String(r.id), name: String(r.name), country: String(r.country), registration: String(r.registration), tax: String(r.tax), address: String(r.address), city: String(r.city), domain: String(r.domain),
  state: String(r.state) as BusinessState, reason: String(r.reason) as Business['reason'], maxByHand: r.max_by_hand === null ? null : Number(r.max_by_hand), note: String(r.note),
  decidedBy: String(r.decided_by), decidedAt: String(r.decided_at), createdAt: String(r.created_at)
});
const toPerson = (r: Row): BusinessPerson => ({
  businessId: String(r.business_id), email: String(r.email), userId: r.user_id ? String(r.user_id) : null, name: String(r.name), role: String(r.role) as BusinessRole, addedAt: String(r.added_at)
});

export async function getBusiness(id: string): Promise<Business | null> {
  const row = (await run('SELECT * FROM telebey_businesses WHERE id = ?', [id])).rows[0];
  return row ? toBusiness(row) : null;
}
const peopleOf = async (id: string) =>
  (await run("SELECT * FROM telebey_business_people WHERE business_id = ? ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END, name, email", [id])).rows.map(toPerson);

/** The companies of a member and what they are there. Whoever was added by their address gets in once that address is theirs for sure. */
export async function businessesOf(user: Member): Promise<{ business: Business; role: BusinessRole }[]> {
  if (user.sure && user.email) await run('UPDATE telebey_business_people SET user_id = ? WHERE user_id IS NULL AND email = ?', [user.id, user.email.toLowerCase()]);
  const res = await run(
    `SELECT b.*, p.role AS my_role FROM telebey_business_people p JOIN telebey_businesses b ON b.id = p.business_id
      WHERE p.user_id = ? AND b.state <> 'closed' ORDER BY b.created_at`,
    [user.id]
  );
  return res.rows.map((r) => ({ business: toBusiness(r), role: String(r.my_role) as BusinessRole }));
}

/** For the menu, on every page: only looks. */
export async function runsCompany(user: Member): Promise<boolean> {
  const res = await run(
    `SELECT 1 FROM telebey_business_people p JOIN telebey_businesses b ON b.id = p.business_id
      WHERE (p.user_id = ? OR (? AND p.user_id IS NULL AND p.email = ?)) AND p.role IN ('owner', 'manager') AND b.state <> 'closed' LIMIT 1`,
    [user.id, user.sure && user.email ? 1 : 0, user.email.toLowerCase()]
  );
  return res.rows.length > 0;
}

/** The ones they run. */
export const managedBy = async (user: Member): Promise<Business[]> => (await businessesOf(user)).filter((b) => manages(b.role)).map((b) => b.business);

/** A company that this member runs. The same answer for one that doesn't exist and for one of somebody else. */
export async function myBusiness(user: Member, id: string, asOwner = false): Promise<Business> {
  const mine = (await businessesOf(user)).find((b) => b.business.id === id);
  if (!mine || !manages(mine.role)) throw new Error('That company isn’t on your account.');
  if (asOwner && mine.role !== 'owner') throw new Error('Only the owner of the company can change this.');
  return mine.business;
}

const mustBeOpen = (b: Business) => {
  if (b.state === 'check') throw new Error('We’re still looking at your company. You’ll hear from us.');
  if (b.state !== 'approved') throw new Error('Your company account isn’t open, so it can’t order.');
};

// ─── The check ──────────────────────────────────────────────────────────────

/** Anybody can have an address here, so it says nothing about a company. */
const FREE_MAIL =
  /^((google|g|y|rocket|fast|proton|hush|tuta(nota)?)mail|yahoo|hotmail|outlook|live|msn|aol|icloud|me|mac|mail|gmx|web|yandex|zoho|inbox|proton|pm|hey|tutanota|tuta|duck|rediffmail|qq|163|126|naver|emirates|eim)\.[a-z.]+$/i;
const domainOf = (email: string) => email.split('@')[1]?.toLowerCase() ?? '';

/** 111111 and 123456 are nobody's number. */
function madeUp(digits: string): boolean {
  const steps = new Set([...digits].slice(1).map((d, i) => Number(d) - Number(digits[i])));
  return digits.length > 2 && steps.size === 1 && [0, 1, -1].includes([...steps][0]);
}

/** How a tax number looks per country. Whether it is really theirs only the tax office can say. */
const TAX: Record<string, { looks: RegExp; say: string }> = {
  AE: { looks: /^1\d{14}$/, say: 'That isn’t a tax number from the Emirates. It has 15 digits and starts with a 1.' },
  SA: { looks: /^3\d{13}3$/, say: 'That isn’t a VAT number from Saudi Arabia. It has 15 digits, and the first and the last one are a 3.' }
};

function readTax(raw: unknown, country: string): string {
  const typed = oneLine(raw, 40);
  if (!typed) return '';
  const key = alike(typed).toUpperCase();
  const known = TAX[country];
  if (known ? !known.looks.test(key) || madeUp(key.slice(1, 14)) : !/^[A-Z0-9]{5,20}$/.test(key) || key.replace(/\D/g, '').length < 4) {
    throw new Error(known?.say ?? 'That tax number isn’t right. Check it, or leave it empty.');
  }
  return key;
}

function readNumber(raw: unknown): string {
  const typed = oneLine(raw, 40);
  const digits = alike(typed).replace(/\D/g, '');
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ./-]{2,}$/u.test(typed) || digits.length < 4 || madeUp(digits)) throw new Error('That licence number isn’t right. Copy it from your trade licence.');
  return typed;
}

function readName(raw: unknown): string {
  const name = oneLine(raw, 100);
  if ((name.match(/\p{L}/gu) ?? []).length < 2 || /:\/\/|\bwww\./i.test(name)) throw new Error('Fill in the name of your company, as it is on the licence.');
  return name;
}

/** Whether we can be sure of an address, and so of the domain in it. */
export const knowsDomains = () => mailOn() || process.env.AUTHENTIC_EMAIL_CHECKED?.trim() === 'true';

/** What the site checked, for the owner and for Admin. `wait` is what still has to be done or looked at. */
export function checksOf(b: Business): { what: 'email' | 'number' | 'tax' | 'double' | 'domain'; ok: boolean }[] {
  return [
    ...(mailOn() ? [{ what: 'email' as const, ok: true }] : []),
    { what: 'number', ok: true },
    ...(b.tax ? [{ what: 'tax' as const, ok: true }] : []),
    { what: 'double', ok: b.reason !== 'double' || b.state === 'approved' },
    { what: 'domain', ok: !!b.domain }
  ];
}

export async function maxLines(b: Business): Promise<number> {
  const rules = await getRules();
  return b.maxByHand ?? (b.domain ? rules.businessLines : rules.businessLinesFree);
}

/** Lines they have, lines that are ordered, and addresses with a place for HomeNet. A blocked line doesn't count. */
export async function linesUsed(id: string): Promise<number> {
  const [sims, orders, homes] = await Promise.all([
    listBusinessSims([id]),
    listBusinessOrders(id),
    run("SELECT COUNT(*) AS c FROM telebey_homes WHERE business_id = ? AND state IN ('approved', 'check')", [id])
  ]);
  const coming = orders
    .filter((o) => o.status === 'processing' || o.status === 'paid')
    .reduce((n, o) => n + Math.max(0, o.items.reduce((m, i) => m + (i.simType ? i.quantity : 0), 0) - sims.filter((s) => s.orderId === o.id).length), 0);
  return sims.filter((s) => s.status !== 'blocked').length + coming + Number(homes.rows[0].c);
}
/** How many lines they can still add. */
export const roomFor = async (b: Business): Promise<number> => Math.max(0, (await maxLines(b)) - (await linesUsed(b.id)));

export interface BusinessAsk { name?: string; country?: string; registration?: string; tax?: string; address?: string; city?: string }

/** Opens a company account, or says what isn't right. */
export function openBusiness(ask: BusinessAsk, user: Member & { displayName: string }): Promise<Business> {
  return oneAtATime(async () => {
    // With email on, the code proves that they can read what is sent to that address.
    if (!user.email || (mailOn() && !user.sure)) throw new Error('Confirm your email address first. You do that once, with a code.');
    const country = oneLine(ask.country, 2).toUpperCase() || sellsIn()?.[0] || 'AE';
    const sells = sellsIn();
    if (!/^[A-Z]{2}$/.test(country) || (sells && !sells.includes(country))) throw new Error('We can’t open company accounts in that country yet.');
    const name = readName(ask.name);
    const registration = readNumber(ask.registration);
    const tax = readTax(ask.tax, country);
    const address = oneLine(ask.address, 200);
    const city = oneLine(ask.city, 60);
    if (alike(address).length < 4 || alike(city).length < 2) throw new Error('Fill in the address and the city of your company.');

    const key = alike(registration);
    const mine = await businessesOf(user);
    const again = mine.find((b) => b.role === 'owner' && b.business.country === country && alike(b.business.registration) === key);
    if (again) return again.business;
    if (mine.filter((b) => b.role === 'owner').length >= MOST_COMPANIES) throw new Error('That’s the most companies for one account. Message us if you need more.');

    const double = (await run("SELECT 1 FROM telebey_businesses WHERE country = ? AND number_key = ? AND state <> 'closed' LIMIT 1", [country, key])).rows.length > 0;
    const domain = domainOf(user.email);
    const own = user.sure && knowsDomains() && !FREE_MAIL.test(domain) ? domain : '';
    const id = `biz-${randomBytes(8).toString('hex')}`;
    const now = new Date().toISOString();
    await (await getDb()).batch([
      {
        sql: `INSERT INTO telebey_businesses (id, name, country, registration, number_key, tax, address, city, domain, state, reason, decided_by, decided_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'system', ?, ?)`,
        args: [id, name, country, registration, key, tax, address, city, own, double ? 'check' : 'approved', double ? 'double' : '', now, now]
      },
      { sql: "INSERT INTO telebey_business_people (business_id, email, user_id, name, role, added_at) VALUES (?, ?, ?, ?, 'owner', ?)", args: [id, user.email.toLowerCase(), user.id, oneLine(user.displayName, 100), now] }
    ], 'write');
    await logAudit(actorOf(user), 'COMPANY_OPEN', id, double ? 'has to be looked at: the same licence number is here already' : `approved by the site${own ? '' : ', with a free email address'}`);
    return (await getBusiness(id))!;
  });
}

/** The licence and the country stay as they were when we said yes. */
export function changeBusiness(id: string, ask: BusinessAsk, user: Member): Promise<Business> {
  return oneAtATime(async () => {
    const b = await myBusiness(user, id, true);
    const name = ask.name === undefined ? b.name : readName(ask.name);
    const tax = ask.tax === undefined ? b.tax : readTax(ask.tax, b.country);
    const address = ask.address === undefined ? b.address : oneLine(ask.address, 200);
    const city = ask.city === undefined ? b.city : oneLine(ask.city, 60);
    if (alike(address).length < 4 || alike(city).length < 2) throw new Error('Fill in the address and the city of your company.');
    await run('UPDATE telebey_businesses SET name = ?, tax = ?, address = ?, city = ? WHERE id = ?', [name, tax, address, city, id]);
    await logAudit(actorOf(user), 'COMPANY_EDIT', id, 'details changed by the owner');
    return (await getBusiness(id))!;
  });
}

/** Only without lines, because those would belong to nobody. What was ordered stays for the books. */
export function closeBusiness(id: string, user: Member): Promise<void> {
  return oneAtATime(async () => {
    await myBusiness(user, id, true);
    if (await linesUsed(id)) throw new Error('This company still has lines, orders or addresses. Block or cancel those first.');
    await shut(id);
    await logAudit(actorOf(user), 'COMPANY_CLOSE', id, 'closed by the owner');
  });
}
const shut = async (id: string) =>
  (await getDb()).batch([
    { sql: "UPDATE telebey_businesses SET state = 'closed', decided_at = ? WHERE id = ?", args: [new Date().toISOString(), id] },
    { sql: 'DELETE FROM telebey_business_people WHERE business_id = ?', args: [id] },
    { sql: "DELETE FROM telebey_homes WHERE business_id = ? AND state IN ('waiting', 'refused', 'ended')", args: [id] }
  ], 'write');

// ─── People ─────────────────────────────────────────────────────────────────

const isEmail = (s: string) => s.length <= 200 && /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/.test(s);
const readEmail = (raw: unknown): string => {
  const email = oneLine(raw, 254).toLowerCase();
  if (!isEmail(email)) throw new Error('Enter the full email address.');
  return email;
};
const put = (businessId: string, p: { email: string; name: string; role?: BusinessRole }) => ({
  sql: `INSERT INTO telebey_business_people (business_id, email, name, role, added_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(business_id, email) DO UPDATE SET name = CASE WHEN excluded.name = '' THEN name ELSE excluded.name END`,
  args: [businessId, p.email, p.name, p.role ?? 'member', new Date().toISOString()]
});

export function addPerson(id: string, input: { email?: string; name?: string; role?: string }, user: Member): Promise<void> {
  return oneAtATime(async () => {
    const role: BusinessRole = input.role === 'manager' ? 'manager' : 'member';
    const b = await myBusiness(user, id, role === 'manager');
    mustBeOpen(b);
    const email = readEmail(input.email);
    if (tooManyBy(b.id, 'company people', 200, 24)) throw new Error(TOO_MANY);
    const known = (await peopleOf(id)).some((p) => p.email === email);
    if (known) throw new Error('This person is already on the list.');
    await (await getDb()).batch([put(id, { email, name: oneLine(input.name, 100), role })], 'write');
    await logAudit(actorOf(user), 'COMPANY_PERSON', id, `${role} added`);
    if (role === 'manager') await notify({ userId: null, userEmail: email }, 'companyManager', { company: companyInMail(b.name) }, `companyManager:${id}:${email}:${Date.now()}`);
  });
}

export function changePerson(id: string, input: { email?: string; name?: string; role?: string }, user: Member): Promise<void> {
  return oneAtATime(async () => {
    const b = await myBusiness(user, id, input.role !== undefined);
    const email = readEmail(input.email);
    const people = await peopleOf(id);
    const person = people.find((p) => p.email === email);
    if (!person) throw new Error('This person isn’t on the list any more.');
    const role = input.role === 'owner' || input.role === 'manager' || input.role === 'member' ? input.role : person.role;
    if (person.role === 'owner' && role !== 'owner' && people.filter((p) => p.role === 'owner').length < 2) throw new Error('A company needs an owner. Make somebody else the owner first.');
    await run('UPDATE telebey_business_people SET role = ?, name = ? WHERE business_id = ? AND email = ?', [role, input.name === undefined ? person.name : oneLine(input.name, 100), id, email]);
    if (role !== person.role) {
      await logAudit(actorOf(user), 'COMPANY_PERSON', id, `${person.role} became ${role}`);
      if (manages(role) && !manages(person.role)) await notify({ userId: person.userId, userEmail: email }, 'companyManager', { company: companyInMail(b.name) }, `companyManager:${id}:${email}:${Date.now()}`);
    }
  });
}

/** Their lines stay the company's. `block` turns them off, otherwise they keep working and can go to somebody else. */
export function removePerson(id: string, input: { email?: string; lines?: string }, user: Member & { displayName: string }): Promise<void> {
  return oneAtATime(async () => {
    const email = readEmail(input.email);
    const people = await peopleOf(id);
    const person = people.find((p) => p.email === email);
    await myBusiness(user, id, !!person && manages(person.role));
    if (!person) return;
    if (person.role === 'owner' && people.filter((p) => p.role === 'owner').length < 2) throw new Error('A company needs an owner. Make somebody else the owner first.');
    const theirs = (await listBusinessSims([id])).filter((s) => usedBy(s, person));
    for (const sim of theirs) {
      if (input.lines === 'block' && sim.status !== 'blocked') await blockBusinessSim(sim.id, id, user);
      await giveLine(sim.id, id, null, actorOf(user));
    }
    await run('DELETE FROM telebey_business_people WHERE business_id = ? AND email = ?', [id, email]);
    await logAudit(actorOf(user), 'COMPANY_PERSON', id, `${person.role} removed, ${theirs.length} lines ${input.lines === 'block' ? 'blocked' : 'kept'}`);
  });
}

const usedBy = (s: ApiSim, p: BusinessPerson) => (s.userId && p.userId ? s.userId === p.userId : !!s.userEmail && s.userEmail.toLowerCase() === p.email);

// ─── Lines ──────────────────────────────────────────────────────────────────

export interface LinesAsk {
  /** One line each. Without an address it is a spare one. */
  rows?: { email?: string; name?: string; planId?: string }[];
  simType?: string;
  shipping?: unknown;
  /** The form's own number, so pressing the button twice is one order. */
  cart?: string;
  totalCents?: number;
}

/** Lines for a team, in one order and one payment. Everybody gets their own line in their own account. */
export function orderLines(id: string, ask: LinesAsk, user: Member & { displayName: string }): Promise<ApiOrder> {
  return oneAtATime(async () => {
    const b = await myBusiness(user, id);
    mustBeOpen(b);
    const rows = ask.rows ?? [];
    if (!rows.length) throw new Error('Add at least one line.');
    if (rows.length > MOST_LINES) throw new Error(`Order at most ${MOST_LINES} lines at a time.`);
    const key = ask.cart ? createHash('sha256').update(JSON.stringify([id, ask.cart, rows.map((r) => [r.email, r.name, r.planId]), ask.simType, ask.shipping, ask.totalCents])).digest('hex') : null;
    const earlier = key ? await orderWithKey(user.id, key) : null;
    if (earlier) return earlier;

    const room = await roomFor(b);
    if (rows.length > room) throw new Error(`Your company can have ${await maxLines(b)} lines. There’s room for ${room} more. Message us if you need more.`);

    const plans = (await listPlans(false)).filter((p) => p.kind === 'plan');
    const simType = ask.simType === 'physical' ? 'physical' : 'esim';
    const items = new Map<string, ApiOrderItem>();
    const people = new Map<string, { email: string; name: string }>();
    for (const row of rows) {
      const plan = plans.find((p) => p.id === row.planId);
      if (!plan) throw new Error('A plan in your list is no longer sold. Choose another one.');
      const typed = oneLine(row.email, 254).toLowerCase();
      if (typed && !isEmail(typed)) throw new Error(`“${typed.slice(0, 80)}” isn’t a full email address.`);
      const who = typed ? { email: typed, name: oneLine(row.name, 100) } : null;
      if (who) people.set(who.email, { email: who.email, name: who.name || people.get(who.email)?.name || '' });
      const item = items.get(plan.id) ?? { id: plan.id, productName: plan.name, variantName: `${plan.dataLabel}, ${plan.validityDays} days`, unitPrice: plan.priceCents, quantity: 0, simType, for: [] };
      item.quantity++;
      item.for!.push(who);
      items.set(plan.id, item);
    }
    const all = [...items.values()];
    await checkSims(all, simType);
    const shipping = simType === 'physical' ? readShipping(ask.shipping) : null;
    const delivery = deliveryCents();
    if (shipping && delivery !== null) all.push({ id: 'delivery', productName: 'Delivery', variantName: shipping.country, unitPrice: delivery, quantity: 1 });
    if (ask.totalCents !== all.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)) throw new Error('A price has changed. Check the new total and order again.');

    const order = await createOrder({ userId: user.id, userEmail: user.email, userName: user.displayName, items: all, status: 'processing', shipping, stockTaken: true, requestKey: key, businessId: id }, actorOf(user));
    if (people.size) await (await getDb()).batch([...people.values()].map((p) => put(id, p)), 'write');
    return order;
  });
}

/** Another period, or extra data, for many lines at once. Asking again for what is still unpaid gives that same order. */
export function renewLines(id: string, ask: { simIds?: string[]; planId?: string }, user: Member & { displayName: string }): Promise<ApiOrder> {
  return oneAtATime(async () => {
    const b = await myBusiness(user, id);
    mustBeOpen(b);
    const ids = new Set(ask.simIds ?? []);
    if (!ids.size) throw new Error('Choose at least one line.');
    if (ids.size > MOST_LINES) throw new Error(`Renew at most ${MOST_LINES} lines at a time.`);
    const lines = (await listBusinessSims([id])).filter((s) => ids.has(s.id));
    if (lines.length !== ids.size) throw new Error('That line isn’t on your account.');
    if (lines.some((s) => s.status !== 'active')) throw new Error('Only a line that is switched on can be renewed.');
    const plan = await getPlan(String(ask.planId ?? ''));
    if (!plan?.isActive) throw new Error('That plan is no longer sold.');
    const homes = await homesOfLines(lines);
    for (const s of lines) mayRenew(s, plan, homes.has(s.id));
    // One of each supplier says enough.
    for (const s of lines.filter((x, n) => lines.findIndex((y) => y.supplier === x.supplier) === n)) await checkRenewal(plan, s);

    const unpaid = (await listBusinessOrders(id)).find(
      (o) => o.status === 'processing' && o.items.length === lines.length && o.items.every((i) => i.id === plan.id && i.renewSimId && ids.has(i.renewSimId)) && o.totalCents === plan.priceCents * lines.length
    );
    if (unpaid) return unpaid;
    return createOrder(
      { userId: user.id, userEmail: user.email, userName: user.displayName, items: lines.map((s) => renewal(s, plan)), status: 'processing', businessId: id },
      actorOf(user)
    );
  });
}

type Package = NonNullable<Awaited<ReturnType<typeof getPlan>>>;
/** Throws when this package can't go on this line. */
export function mayRenew(sim: ApiSim, plan: Package, atHome: boolean): void {
  if (plan.kind === 'topup') {
    if (atHome) throw new Error('There’s no extra data for HomeNet. Renew it instead.');
    if (sim.expiresAt && Date.parse(sim.expiresAt) < Date.now()) throw new Error('This plan has ended. Renew it instead.');
    if (plan.dataLimitMb > 0 && (sim.planDataLimitMb ?? -1) < 0) throw new Error('This plan has no data limit, so there is nothing to top up.');
  } else if (atHome !== (plan.kind === 'homenet')) throw new Error(atHome ? 'That plan is for phones. Choose a HomeNet package.' : 'That package is for HomeNet. Choose a plan for phones.');
}
export function renewal(sim: ApiSim, plan: Package): ApiOrderItem {
  const line = sim.msisdn ? `+${sim.msisdn}` : `SIM ending ${sim.iccid.slice(-4)}`;
  const topUp = plan.kind === 'topup';
  return {
    id: plan.id,
    productName: topUp ? `Top up ${plan.name}` : `Renew ${plan.name}`,
    variantName: topUp ? `Adds ${plan.dataLabel} to ${line}` : `${plan.validityDays} days for ${line}`,
    unitPrice: plan.priceCents,
    quantity: 1,
    renewSimId: sim.id,
    ...(topUp ? { topUp } : {})
  };
}

/** Hands a line to somebody, or takes it from whoever has it. */
export function handLine(id: string, ask: { simId?: string; email?: string; name?: string }, user: Member): Promise<void> {
  return oneAtATime(async () => {
    const b = await myBusiness(user, id);
    const to = ask.email ? { email: readEmail(ask.email), name: oneLine(ask.name, 100) } : null;
    if (to) mustBeOpen(b);
    const simId = String(ask.simId ?? '');
    if (to && (await homesOfLines([{ id: simId }])).size) throw new Error('This line belongs to an address, not to a person.');
    const person = to && (await peopleOf(id)).find((p) => p.email === to.email);
    const sim = await giveLine(simId, id, to && { email: to.email, name: to.name || person?.name || '' }, actorOf(user));
    if (!to) return;
    await (await getDb()).batch([put(id, to)], 'write');
    if (to.email !== user.email.toLowerCase()) await tellNewLine(sim);
  });
}

/** Lost or stolen. Works for a company that was stopped too. */
export async function blockBusinessLine(id: string, simId: string, user: Member & { displayName: string }): Promise<void> {
  await myBusiness(user, id);
  await blockBusinessSim(simId, id, user);
}

/** Somebody with a line of the company runs out. Their managers hear it, at most once a day. */
export async function askForData(sim: ApiSim, user: Member & { displayName: string }): Promise<void> {
  const b = sim.businessId ? await getBusiness(sim.businessId) : null;
  if (!b || b.state === 'closed') throw new Error('This line isn’t from a company.');
  const day = new Date().toISOString().slice(0, 10);
  const name = plain(user.displayName, 60) || user.email;
  for (const p of (await peopleOf(b.id)).filter((x) => manages(x.role))) {
    await notify({ userId: p.userId, userEmail: p.email }, 'companyAsk', { name, line: plain(lineLabel(sim), 40) }, `companyAsk:${sim.id}:${p.email}:${day}`, sim.id);
  }
}

// ─── The company's page ─────────────────────────────────────────────────────

/** Everything a manager sees. How much data a line used, not where somebody was. */
export async function businessPage(user: Member, id: string) {
  const mine = (await businessesOf(user)).find((b) => b.business.id === id);
  if (!mine || !manages(mine.role)) return null;
  const { business: b, role } = mine;
  const [people, sims, orders, max, used] = await Promise.all([peopleOf(id), listBusinessSims([id]), listBusinessOrders(id), maxLines(b), linesUsed(id)]);
  const homes = await homesOfLines(sims);
  return {
    business: { id: b.id, name: b.name, country: b.country, registration: b.registration, tax: b.tax, address: b.address, city: b.city, domain: b.domain, state: b.state, reason: b.reason, createdAt: b.createdAt },
    role, checks: checksOf(b), max, used,
    /** The small number of lines that goes with a free email address. */
    few: b.maxByHand === null && !b.domain,
    people: people.map((p) => {
      const theirs = sims.filter((s) => s.status !== 'blocked' && usedBy(s, p));
      /** `free`: how many of those can go to somebody else. */
      return { email: p.email, name: p.name, role: p.role, joined: !!p.userId, me: p.userId === user.id, lines: theirs.length, free: theirs.filter((s) => !inPhone(s) && !homes.has(s.id)).length };
    }),
    lines: sims.map((s) => ({
      id: s.id, number: s.msisdn, iccid: s.iccid, simType: s.simType, inPhone: inPhone(s), status: s.status, planName: s.planName, planKind: homes.has(s.id) ? ('homenet' as const) : ('plan' as const),
      place: homes.has(s.id) ? [homes.get(s.id)!.building, homes.get(s.id)!.unit].filter(Boolean).join(', ') : '',
      usedMb: s.dataUsedMb, limitMb: s.planDataLimitMb, expiresAt: s.expiresAt, expired: !!s.expiresAt && Date.parse(s.expiresAt) < Date.now(),
      person: s.userEmail ? { email: s.userEmail, name: people.find((p) => usedBy(s, p))?.name || s.userName } : null
    })),
    orders: orders.map((o) => ({
      id: o.id, createdAt: o.createdAt, totalCents: o.totalCents, refundedCents: o.refundedCents, status: o.status, tracking: o.tracking, by: o.userName || o.userEmail,
      items: o.items.filter((i) => i.id !== 'delivery').map((i) => ({ name: i.productName, quantity: i.quantity }))
    }))
  };
}

/** The names of the companies that pay for these lines or orders, and whether this member orders for them. */
export async function payersOf(of: { businessId?: string | null }[], user: Member): Promise<Map<string, { name: string; mine: boolean }>> {
  const ids = [...new Set(of.map((x) => x.businessId).filter((id): id is string => !!id))];
  if (!ids.length) return new Map();
  const [runs, all] = await Promise.all([managedBy(user), Promise.all(ids.map(getBusiness))]);
  return new Map(all.filter((b): b is Business => !!b).map((b) => [b.id, { name: b.name, mine: runs.some((r) => r.id === b.id) }]));
}

/** Whether this member runs the company of this order. */
export async function runsOrder(order: ApiOrder, user: Member): Promise<boolean> {
  return !!order.businessId && (await managedBy(user)).some((b) => b.id === order.businessId);
}

/** The buyer's lines on an invoice. */
export async function buyerLines(order: ApiOrder): Promise<string[]> {
  const b = order.businessId ? await getBusiness(order.businessId) : null;
  return b ? [b.name, [b.address, b.city].filter(Boolean).join(', '), b.registration, b.tax].filter(Boolean) : [];
}

// ─── When a customer is deleted ─────────────────────────────────────────────

/** Why this customer can't go yet: a company with lines would have no owner left. */
export async function onlyOwnerOf(userIds: string[], email: string): Promise<{ id: string; name: string; lines: number }[]> {
  const rows = (await run("SELECT * FROM telebey_business_people WHERE role = 'owner'")).rows.map(toPerson);
  const theirs = (p: BusinessPerson) => (p.userId ? userIds.includes(p.userId) : !!email && p.email === email);
  const out: { id: string; name: string; lines: number }[] = [];
  for (const id of new Set(rows.filter(theirs).map((p) => p.businessId))) {
    if (rows.some((p) => p.businessId === id && !theirs(p))) continue;
    const b = await getBusiness(id);
    if (b && b.state !== 'closed') out.push({ id, name: b.name, lines: await linesUsed(id) });
  }
  return out;
}

/** Takes somebody off every company. One that has nobody left is closed. */
export async function forgetPerson(userIds: string[], email: string): Promise<void> {
  const alone = await onlyOwnerOf(userIds, email);
  for (const b of alone) await shut(b.id);
  for (const id of userIds) await run('DELETE FROM telebey_business_people WHERE user_id = ?', [id]);
  if (email) await run('DELETE FROM telebey_business_people WHERE user_id IS NULL AND email = ?', [email]);
}

// ─── Admin ──────────────────────────────────────────────────────────────────

export async function businessesForAdmin() {
  const rows = (await run('SELECT * FROM telebey_businesses ORDER BY created_at DESC')).rows.map(toBusiness);
  return {
    rules: await getRules(),
    items: await Promise.all(
      rows.map(async (b) => {
        const people = await peopleOf(b.id);
        const twins = rows.filter((x) => x.id !== b.id && x.state !== 'closed' && x.country === b.country && alike(x.registration) === alike(b.registration));
        return {
          ...b, checks: checksOf(b), max: await maxLines(b), used: await linesUsed(b.id), people: people.length,
          owners: people.filter((p) => p.role === 'owner').map((p) => ({ email: p.email, name: p.name })), twins: twins.map((x) => ({ id: x.id, name: x.name }))
        };
      })
    )
  };
}

/** `stop` keeps the lines on, but nothing new can be ordered. */
export async function manageBusiness(id: string, input: { action?: string; maxByHand?: number | null; note?: string; email?: string }, actor: string): Promise<void> {
  await oneAtATime(async () => {
    const b = await getBusiness(id);
    if (!b) throw new Error('This company is gone. Reload the page.');
    const now = new Date().toISOString();
    const to = ({ approve: 'approved', refuse: 'refused', stop: 'stopped' } as Record<string, BusinessState>)[input.action ?? ''];
    if (to) {
      if (b.state === 'closed') throw new Error('The owner closed this company.');
      if (b.state === to) return;
      await run("UPDATE telebey_businesses SET state = ?, reason = 'person', decided_by = ?, decided_at = ? WHERE id = ?", [to, actingAdmin()?.name ?? actor, now, id]);
      const kind = to === 'approved' ? 'companyOpen' : 'companyNo';
      for (const p of (await peopleOf(id)).filter((x) => x.role === 'owner')) await notify({ userId: p.userId, userEmail: p.email }, kind, { company: companyInMail(b.name) }, `${kind}:${id}:${now}:${p.email}`);
    } else if (input.action === 'save') {
      const most = input.maxByHand === undefined ? b.maxByHand : input.maxByHand;
      if (most !== null && !(Number.isInteger(most) && most >= 0 && most <= 10_000)) throw new Error('The number of lines has to be a whole number, at most 10,000.');
      await run('UPDATE telebey_businesses SET max_by_hand = ?, note = ? WHERE id = ?', [most, input.note === undefined ? b.note : String(input.note).trim().slice(0, 1000), id]);
    } else if (input.action === 'owner') {
      // When the only owner is gone.
      const email = readEmail(input.email);
      await (await getDb()).batch([put(id, { email, name: '' }), { sql: "UPDATE telebey_business_people SET role = 'owner' WHERE business_id = ? AND email = ?", args: [id, email] }], 'write');
      await notify({ userId: null, userEmail: email }, 'companyManager', { company: companyInMail(b.name) }, `companyManager:${id}:${email}:${now}`);
    } else throw new Error('Unknown action.');
    await logAudit(actor, 'COMPANY_ADMIN', id, `${input.action} ${b.name}`);
  });
}
