import { randomUUID } from 'node:crypto';
import { recordProviderError } from '../telemetry';
import { getDb } from '../telebeyStore';
import { firstySupplier } from './firsty';
import { httpSupplier } from './http';
import { miragetelSupplier } from './miragetel';
import { sudarvaSupplier } from './sudarva';
import { telnyxSupplier } from './telnyx';
import { zetexaSupplier } from './zetexa';
import { isSilent, reason } from './refused';
import { ACCOUNTS, accountOf, hasAccount, hasKeys, sellers, setting, settingsVersion } from './settings';
import type { Get, Supplier } from './types';

export type ProviderId = 'firsty' | 'miragetel' | 'telnyx' | 'zetexa' | 'sudarva' | 'http';

const KNOWN: Record<ProviderId, (get?: Get) => Supplier> = {
  firsty: firstySupplier,
  miragetel: miragetelSupplier,
  telnyx: telnyxSupplier,
  zetexa: zetexaSupplier,
  sudarva: sudarvaSupplier,
  http: httpSupplier
};
const LABELS: Record<ProviderId, string> = { firsty: ACCOUNTS.firsty.label, miragetel: 'MirageTEL', telnyx: 'Telnyx', zetexa: ACCOUNTS.zetexa.label, sudarva: 'Sudarva', http: 'Your own supplier' };
/** A connection with other keys than the saved ones, to try them first. */
export const tryOut = (id: ProviderId, get: Get): Supplier => KNOWN[id](get);

export interface ProviderSummary {
  id: Exclude<ProviderId, 'http'>;
  label: string;
  mode: string;
  /** New eSIMs are bought here. */
  active: boolean;
  configured: boolean;
  envKeys: string[];
  /** Written after the supplier's own documents. That is not the same as tried with a real account. */
  proven: boolean;
  /** What it was written after, in a sentence for Admin. */
  basis: string;
}

export interface SpnVerificationStatus {
  customSpn: 'TELEBEY';
  verified: boolean;
  testCity: 'Dubai';
  requiredCarriers: string[];
  notice: string;
}

export interface Seller { id: string; supplier: Supplier | null; problem: string }

const made = new Map<string, Seller>();
let madeWith = -1;
/** Clear cached supplier instance (used in tests or after env switch). */
export const resetSupplierCache = () => made.clear();

/** Lines of a test account after the switch to the live one, or the other way round. See settings.ts. */
const ASIDE = /^(\w+)-(test|live)$/;
export const isPutAside = (id: string): boolean => hasAccount(ASIDE.exec(id)?.[1] ?? '');
export const isOldTest = (id: string): boolean => isPutAside(id) && id.endsWith('-test');

function connect(id: string): Seller {
  // Somebody changed the keys in Admin.
  if (madeWith !== settingsVersion()) {
    made.clear();
    madeWith = settingsVersion();
  }
  const known = made.get(id);
  if (known) return known;
  const now: Seller = { id, supplier: null, problem: '' };
  try {
    if (isPutAside(id)) {
      const [, name, kind] = ASIDE.exec(id)!;
      now.problem = `This is from the ${kind} account of ${ACCOUNTS[name as keyof typeof ACCOUNTS].label}, and the other one is connected now.`;
    } else if (id && !Object.hasOwn(KNOWN, id)) {
      throw new Error(`SUPPLIER “${id}” is unknown. Switchable providers: ${Object.keys(KNOWN).join(', ')}.`);
    } else if (id) now.supplier = KNOWN[id as ProviderId]();
  } catch (err) {
    now.problem = err instanceof Error ? err.message : String(err);
    console.error('[supplier]', now.problem);
  }
  made.set(id, now);
  return now;
}

/** Everybody we buy new eSIMs from, set with SUPPLIER on the server or switched on in Admin. The first choice comes first. */
export const sellersNow = (): Seller[] => sellers().map(connect);
/** One supplier by its name, or else the first that works. */
export const supplier = (id = ''): Supplier | null => (id ? connect(id).supplier : (sellersNow().find((s) => s.supplier)?.supplier ?? null));
export const supplierProblem = (id = ''): string => (id ? connect(id).problem : supplier() ? '' : (sellersNow()[0]?.problem ?? ''));
/** How people call it, also when it isn't connected. */
export function supplierName(id: string): string {
  const [, name = id, kind] = (isPutAside(id) && ASIDE.exec(id)) || [];
  return connect(id).supplier?.name ?? `${Object.hasOwn(LABELS, name) ? LABELS[name as ProviderId] : name}${kind ? ` (${kind} account)` : ''}`;
}

const nobody = new Map<string, number>();
/** With more than one supplier, whoever knows a SIM number has it. */
async function whoKnows(iccid: string): Promise<string> {
  if (Date.now() - (nobody.get(iccid) ?? 0) < 86_400_000) return '';
  let sure = true;
  for (const s of sellersNow()) {
    if (!s.supplier) continue;
    try {
      await s.supplier.line(iccid);
      await (await getDb()).execute({ sql: "UPDATE telebey_sims SET supplier = ? WHERE iccid = ? AND supplier = ''", args: [s.id, iccid] });
      return s.id;
    } catch (err) {
      if (isSilent(err)) sure = false;
    }
  }
  if (sure) nobody.set(iccid, Date.now());
  return '';
}

/**
 * A line stays with the supplier it came from. So an earlier supplier is still asked about its own lines, for as long as its keys are there.
 */
async function cameFrom(iccid: string): Promise<string> {
  if (!/^\d{18,22}$/.test(iccid)) return '';
  const row = (await (await getDb()).execute({ sql: 'SELECT supplier FROM telebey_sims WHERE iccid = ?', args: [iccid] })).rows[0];
  return row ? String(row.supplier) || (sellers().length > 1 ? whoKnows(iccid) : '') : '';
}
export async function sellerOf(iccid: string): Promise<Seller | null> {
  const id = (await cameFrom(iccid)) || (sellersNow().find((s) => s.supplier) ?? sellersNow()[0])?.id;
  return id ? connect(id) : null;
}
export const supplierFor = async (iccid: string): Promise<Supplier | null> => (await sellerOf(iccid))?.supplier ?? null;

/** Whoever sells now, and earlier ones that customers still have lines of. */
export async function suppliersInUse(): Promise<(Seller & { sells: boolean; lines: number })[]> {
  const res = await (await getDb()).execute("SELECT supplier, COUNT(*) AS c FROM telebey_sims WHERE status IN ('assigned', 'pending', 'active') GROUP BY supplier");
  const now = sellers();
  const lines = new Map<string, number>(now.map((id) => [id, 0]));
  for (const r of res.rows) {
    // With more than one, a line without a name belongs to nobody yet.
    const id = String(r.supplier) || (now.length === 1 ? now[0] : '');
    if (id) lines.set(id, (lines.get(id) ?? 0) + Number(r.c));
  }
  return [...lines].map(([id, n]) => ({ ...connect(id), sells: now.includes(id), lines: n }));
}

/** Everybody whose reports can come in: also one that is switched off and has no lines any more, as long as its keys are there. */
export async function whoReports(): Promise<Seller[]> {
  const ids = new Set([...(await suppliersInUse()).map((s) => s.id), ...Object.keys(ACCOUNTS).filter((id) => hasAccount(id) && hasKeys(id))]);
  return [...ids].map(connect).filter((s) => s.supplier);
}

const guessed = (name: string, why: string) => `${why}, so this connection is a guess. Ask ${name} for its documents and a test account before you use it.`;

const seen = (name: string) => setting(name) !== '';
const guessedMode = (name: string) => (/sandbox|test/i.test(setting(name)) ? 'sandbox' : 'configured');

/** Lists all 5 switchable eSIM providers and whether their keys are there (never exposes secret values). */
export function providerCatalog(): ProviderSummary[] {
  const now = sellers();
  const all: Omit<ProviderSummary, 'active' | 'label'>[] = [
    {
      id: 'zetexa',
      mode: accountOf('zetexa'),
      configured: hasKeys('zetexa'),
      envKeys: ['SUPPLIER=zetexa', 'ZETEXA_ACCESS_TOKEN', 'ZETEXA_EMAIL', 'ZETEXA_PASSWORD', 'ZETEXA_API_URL', 'ZETEXA_WEBHOOK_SECRET'],
      proven: true,
      basis: 'Follows Zetexa’s own API documents. Order one eSIM yourself before customers do.'
    },
    {
      id: 'firsty',
      mode: accountOf('firsty'),
      configured: hasKeys('firsty'),
      envKeys: ['SUPPLIER=firsty', 'FIRSTY_CLIENT_ID', 'FIRSTY_CLIENT_SECRET', 'FIRSTY_API_URL', 'FIRSTY_WEBHOOK_SECRET'],
      proven: true,
      basis: 'Follows Firsty’s own API documents. Order one eSIM yourself before customers do.'
    },
    {
      id: 'telnyx',
      mode: 'live',
      configured: seen('TELNYX_API_KEY'),
      envKeys: ['SUPPLIER=telnyx', 'TELNYX_API_KEY', 'TELNYX_SIM_CARD_GROUP_ID', 'TELNYX_SPN', 'TELNYX_PUBLIC_KEY'],
      proven: true,
      basis: 'Follows Telnyx’s own library. Telnyx bills by use and has no packages, so Telebey sets a limit for each line and stops it when its plan is over. Order one eSIM yourself before customers do.'
    },
    {
      id: 'miragetel',
      mode: guessedMode('MIRAGETEL_API_URL'),
      configured: seen('MIRAGETEL_API_URL') && seen('MIRAGETEL_API_KEY'),
      envKeys: ['SUPPLIER=miragetel', 'MIRAGETEL_API_URL', 'MIRAGETEL_API_KEY', 'MIRAGETEL_API_SECRET'],
      proven: false,
      basis: guessed('MirageTEL', 'No public API documents could be found')
    },
    {
      id: 'sudarva',
      mode: guessedMode('SUDARVA_API_URL'),
      configured: seen('SUDARVA_API_URL') && seen('SUDARVA_API_KEY'),
      envKeys: ['SUPPLIER=sudarva', 'SUDARVA_API_URL', 'SUDARVA_API_KEY', 'SUDARVA_API_SECRET'],
      proven: false,
      basis: guessed('Sudarva', 'No public API documents could be found')
    }
  ];
  return all.map((p) => ({ ...p, label: LABELS[p.id], active: now.includes(p.id) }));
}

/**
 * Custom SPN TELEBEY gate:
 * Custom SPN must never be promised to customers until verified on a real eSIM in Dubai on du and Etisalat.
 */
export function spnStatus(): SpnVerificationStatus {
  const verified = process.env.TELEBEY_SPN_VERIFIED === 'true';
  return {
    customSpn: 'TELEBEY',
    verified,
    testCity: 'Dubai',
    requiredCarriers: ['du (UAE)', 'Etisalat / e& (UAE)'],
    notice: verified
      ? 'Custom SPN TELEBEY verified on real eSIM in Dubai (du & Etisalat).'
      : 'Not yet promised publicly: custom SPN TELEBEY must be tested on a real eSIM in Dubai on du and Etisalat first.'
  };
}

/** Only looks, or comes round again by itself. A failure of these needs nobody. */
const BY_ITSELF = ['usage', 'limit', 'coverage', 'plans', 'wallet', 'reports', 'webhook'];

/** How many calls in a row nobody answered. */
const silent = new Map<string, number>();
/** Down altogether, so don't wait for every single line to time out. */
export const seemsDown = (id: string): boolean => (silent.get(id) ?? 0) >= 3;
export const startOver = () => silent.clear();

interface Meter { answered: number; silent: number; ms: number[]; answeredAt: string; silentAt: string; why: string }
const meters = new Map<string, Meter>();
/** What this server saw of a supplier since it started. There are no numbers before the first call. */
export function measured(id: string) {
  const m = meters.get(id);
  const times = [...(m?.ms ?? [])].sort((a, b) => a - b);
  return {
    calls: (m?.answered ?? 0) + (m?.silent ?? 0),
    unanswered: m?.silent ?? 0,
    unansweredInARow: silent.get(id) ?? 0,
    medianMs: times.length ? times[times.length >> 1] : null,
    lastAnsweredAt: m?.answeredAt || null,
    lastUnansweredAt: m?.silentAt || null,
    problem: m?.why ?? ''
  };
}

/** One call to one supplier, for whoever decides itself what a no means. */
export async function tell<T>(id: string, work: (s: Supplier) => Promise<T>): Promise<T> {
  const { supplier: s, problem } = connect(id);
  if (!s) throw new Error(problem);
  const m = meters.get(id) ?? { answered: 0, silent: 0, ms: [], answeredAt: '', silentAt: '', why: '' };
  meters.set(id, m);
  const started = Date.now();
  const answered = () => {
    m.answered++;
    m.ms = [...m.ms.slice(-99), Date.now() - started];
    m.answeredAt = new Date().toISOString();
  };
  try {
    const value = await work(s);
    silent.delete(id);
    answered();
    return value;
  } catch (err) {
    if (isSilent(err)) {
      silent.set(id, (silent.get(id) ?? 0) + 1);
      Object.assign(m, { silent: m.silent + 1, silentAt: new Date().toISOString(), why: reason(err) });
      recordProviderError();
    } else {
      // A no is an answer too.
      silent.set(id, 0);
      answered();
    }
    throw err;
  }
}

/**
 * Makes one call to a supplier and keeps a record of it. `target` is the line, and it goes to whoever that line is from. `at` names the supplier
 * when it isn't about a line. Returns null when it failed: the caller carries on, and Admin shows it under Suppliers so somebody can do it by hand.
 * What repeats by itself is only recorded when it fails. `ref` is kept with a failure, for doing it again.
 */
export async function ask<T>(action: string, target: string, work: (s: Supplier) => Promise<T>, ref = '', at = ''): Promise<{ value: T } | null> {
  const id = at || (await sellerOf(target))?.id;
  // Nobody is connected. Or it is from a test account, and that one is gone.
  if (!id || isOldTest(id)) return null;
  const started = Date.now();
  try {
    const value = await tell(id, work);
    await settle(action, target, ref, id);
    if (!BY_ITSELF.includes(action)) await record({ action, target, ok: true, ms: Date.now() - started, ref, at: id });
    return { value };
  } catch (err) {
    await record({ action, target, ok: false, message: reason(err), ms: Date.now() - started, ref, at: id });
    return null;
  }
}

const BY_HAND = 1;
const WORKED_LATER = 2;

export interface Step { action: string; target: string; ok: boolean; message?: string; ms: number; ref: string; at: string }
export async function record({ action, target, ok, message = '', ms, ref, at }: Step): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  // The same step going wrong again stays one line. What isn't about a line or an order is kept for each supplier.
  if (!ok) {
    const again = await db.execute({
      sql: `UPDATE telebey_supplier_log SET message = ?, ms = ?, tries = tries + 1, last_at = ?, supplier = ?
        WHERE action = ? AND target = ? AND ref = ? AND ok = 0 AND handled = 0 AND (target <> '' OR supplier = ?)`,
      args: [message.slice(0, 1000), ms, now, at, action, target, ref, at]
    });
    if (again.rowsAffected) return;
  }
  await db.execute({
    sql: 'INSERT INTO telebey_supplier_log (id, action, target, ok, message, ms, created_at, ref, supplier) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    args: [randomUUID(), action, target, ok ? 1 : 0, message.slice(0, 1000), ms, now, ref, at]
  });
}

/** A step that went wrong before is done now, or isn't needed any more. */
export async function settle(action: string, target: string, ref: string, at = ''): Promise<void> {
  await (await getDb()).execute({
    sql: `UPDATE telebey_supplier_log SET handled = ? WHERE action = ? AND target = ? AND ref = ? AND ok = 0 AND handled = 0 AND (target <> '' OR supplier IN ('', ?))`,
    args: [WORKED_LATER, action, target, ref, at]
  });
}

export interface FailedStep { id: string; action: string; target: string; ref: string; at: string; message: string; createdAt: string; told: boolean }

/** Steps that went wrong and that nobody has done by hand yet, the oldest first. */
export async function failedSteps(): Promise<FailedStep[]> {
  const res = await (await getDb()).execute(`SELECT * FROM telebey_supplier_log WHERE ok = 0 AND handled = 0 AND action NOT IN (${BY_ITSELF.map((a) => `'${a}'`).join()}) ORDER BY created_at LIMIT 200`);
  return res.rows.map((r) => ({
    id: String(r.id), action: String(r.action), target: String(r.target), ref: String(r.ref), at: String(r.supplier), message: String(r.message), createdAt: String(r.created_at), told: !!r.told_at
  }));
}
export async function markTold(id: string): Promise<void> {
  await (await getDb()).execute({ sql: 'UPDATE telebey_supplier_log SET told_at = ? WHERE id = ?', args: [new Date().toISOString(), id] });
}
/** Whether this was ever tried, or somebody said they did it themselves. */
export async function wasSeen(ref: string): Promise<{ tried: boolean; byHand: boolean }> {
  const { rows } = await (await getDb()).execute({ sql: 'SELECT handled FROM telebey_supplier_log WHERE ref = ?', args: [ref] });
  return { tried: rows.length > 0, byHand: rows.some((r) => Number(r.handled) === BY_HAND) };
}

/** Nothing left to do for it: the order was cancelled, say. */
export const dropStep = (s: FailedStep): Promise<void> => settle(s.action, s.target, s.ref);

export async function supplierLog(limit = 100) {
  const db = await getDb();
  await db.execute({ sql: 'DELETE FROM telebey_supplier_log WHERE created_at < ?', args: [new Date(Date.now() - 60 * 86_400_000).toISOString()] });
  const res = await db.execute({ sql: 'SELECT * FROM telebey_supplier_log ORDER BY created_at DESC LIMIT ?', args: [limit] });
  return res.rows.map((r) => ({
    id: String(r.id),
    action: String(r.action),
    target: String(r.target),
    ref: String(r.ref),
    supplier: r.supplier ? supplierName(String(r.supplier)) : '',
    ok: Number(r.ok) === 1,
    handled: Number(r.handled) > 0,
    workedLater: Number(r.handled) === WORKED_LATER,
    tries: Number(r.tries ?? 1),
    message: String(r.message),
    ms: Number(r.ms),
    createdAt: String(r.created_at)
  }));
}

/** Failed steps that somebody still has to do by hand. A failed check of use or limit just runs again. */
export async function supplierTodo(): Promise<number> {
  const db = await getDb();
  return Number(
    (await db.execute(`SELECT COUNT(*) AS c FROM telebey_supplier_log WHERE ok = 0 AND handled = 0 AND action NOT IN (${BY_ITSELF.map((a) => `'${a}'`).join()})`)).rows[0].c
  );
}

export async function markHandled(id: string): Promise<void> {
  const db = await getDb();
  await db.execute({ sql: 'UPDATE telebey_supplier_log SET handled = ? WHERE id = ?', args: [BY_HAND, id] });
}
