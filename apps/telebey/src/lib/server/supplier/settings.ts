import type { Client, InStatement } from '@libsql/client';
import { openDb } from '../db';
import { invalidateCache } from '../fastCache';
import { inTurn } from '../inTurn';
import { note } from '../securityLog';
import { seal, unseal } from '../vault';

/**
 * Who we buy eSIMs from, and with which keys. What is set on the server counts first. The rest is filled in under Admin > Suppliers, and its
 * keys lie locked in the database. More than one supplier can sell at the same time.
 */

export interface KeyField {
  /** The name it has on the server. In the database it has the same. */
  name: string;
  label: string;
  hint?: string;
  /** Never shown again once it is saved. */
  secret?: true;
  /** Anything can be in it. The others are one word. */
  free?: true;
  optional?: true;
}
export interface Account {
  label: string;
  /** Only these two addresses, so nobody in Admin can have the keys sent somewhere else. */
  test: string;
  live: string;
  urlKey: string;
  webhookKey: string;
  fields: KeyField[];
}

/** The suppliers that can be connected in Admin. The others are set on the server, see index.ts. */
export const ACCOUNTS = {
  zetexa: {
    label: 'Zetexa',
    test: 'https://apistg.zetexa.com',
    live: 'https://api.zetexa.com',
    urlKey: 'ZETEXA_API_URL',
    webhookKey: 'ZETEXA_WEBHOOK_SECRET',
    fields: [
      { name: 'ZETEXA_ACCESS_TOKEN', label: 'Access token', hint: 'Zetexa gives you this with your account.', secret: true },
      { name: 'ZETEXA_EMAIL', label: 'Email of your Zetexa account' },
      { name: 'ZETEXA_PASSWORD', label: 'Password of your Zetexa account', secret: true, free: true },
      { name: 'ZETEXA_WEBHOOK_SECRET', label: 'Secret for reports', hint: 'You get it when you give Zetexa the address for reports. You can add it later.', secret: true, optional: true }
    ]
  },
  firsty: {
    label: 'Firsty',
    test: 'https://connect.test.firsty.app/api/v3',
    live: 'https://connect.firsty.app/api/v3',
    urlKey: 'FIRSTY_API_URL',
    webhookKey: 'FIRSTY_WEBHOOK_SECRET',
    fields: [
      { name: 'FIRSTY_CLIENT_ID', label: 'Client ID', hint: 'In the partner area of Firsty. The test account and the live account each have their own.' },
      { name: 'FIRSTY_CLIENT_SECRET', label: 'Client secret', secret: true }
    ]
  }
} satisfies Record<string, Account>;
export type AccountId = keyof typeof ACCOUNTS;
export const hasAccount = (id: string): id is AccountId => Object.hasOwn(ACCOUNTS, id);
const account = (id: AccountId): Account => ACCOUNTS[id];

export type DataUnit = 'B' | 'KB' | 'MB' | 'GB';
export interface Settings {
  /** We buy new eSIMs there. Lines it already has are looked after anyway. */
  on: boolean;
  /** The lowest comes first. */
  place: number;
  live: boolean;
  /** Below this much in the wallet somebody hears it. */
  lowCents?: number;
  /** What Zetexa's data counter counts in, and whether it counts what is left. Its documents don't say. */
  unit?: DataUnit;
  countsLeft?: boolean;
  /** Found out by the server, from an eSIM with known use. */
  unitLearned?: boolean;
  /** Our address for reports, as it is known there. */
  endpoint?: { ref: string; url: string };
  lastReport?: string;
}
const NEW: Settings = { on: false, place: 0, live: false };

interface Saved { keys: Record<string, string>; settings: Settings; account: string }
let saved = new Map<AccountId, Saved>();
let version = 0;
/** Goes up when keys change, so nobody goes on with a connection from before. */
export const settingsVersion = (): number => version;

const env = (name: string): string => (process.env[name] ?? '').trim();
export const onServer = (name: string): boolean => env(name) !== '';

/** One setting of a supplier: from the server, otherwise from Admin. Empty when neither has it. */
export function setting(name: string): string {
  if (env(name)) return env(name);
  for (const [id, s] of saved) {
    if (s.keys[name]) return s.keys[name];
    if (account(id).urlKey === name) return s.settings.live ? account(id).live : account(id).test;
  }
  return '';
}
export const settingsOf = (id: AccountId): Settings => ({ ...NEW, ...saved.get(id)?.settings });
/** Everything it can't do without is there. */
export const hasKeys = (id: AccountId): boolean => account(id).fields.every((f) => f.optional || setting(f.name) !== '');
/** An address of our own choice, in a test, isn't the live one. */
export const accountOf = (id: AccountId): 'test' | 'live' => (setting(account(id).urlKey).replace(/\/+$/, '') === account(id).live ? 'live' : 'test');

/** Set with SUPPLIER on the server, so Admin can't switch these off. */
export const fixedSellers = (): string[] => [...new Set(env('SUPPLIER').toLowerCase().split(/[\s,;]+/).filter(Boolean))];
/** Everybody we buy from, the first choice first. */
export function sellers(): string[] {
  const fixed = fixedSellers();
  const more = [...saved].filter(([id, s]) => s.settings.on && !fixed.includes(id)).sort(([, a], [, b]) => a.settings.place - b.settings.place);
  return [...fixed, ...more.map(([id]) => id)];
}
/** The first choice, or nothing. */
export const activeSupplier = (): string => sellers()[0] ?? '';

export const SUPPLIER_TABLES = [
  `CREATE TABLE IF NOT EXISTS telebey_suppliers (
    id TEXT PRIMARY KEY,
    secrets TEXT NOT NULL DEFAULT '',
    settings_json TEXT NOT NULL DEFAULT '{}',
    account TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  )`,
  // What each supplier sells. A supplier that doesn't say what something costs leaves cost_cents empty.
  `CREATE TABLE IF NOT EXISTS telebey_supplier_packages (
    supplier TEXT NOT NULL,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    data_mb INTEGER NOT NULL,
    days INTEGER,
    countries TEXT NOT NULL DEFAULT '',
    region TEXT NOT NULL DEFAULT '',
    networks TEXT NOT NULL DEFAULT '',
    cost_cents INTEGER,
    currency TEXT NOT NULL DEFAULT '',
    recurring INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    seen_at TEXT NOT NULL,
    gone_at TEXT,
    PRIMARY KEY (supplier, code)
  )`,
  // Every eSIM and package we bought, or tried to. See book.ts.
  `CREATE TABLE IF NOT EXISTS telebey_purchases (
    key TEXT PRIMARY KEY,
    supplier TEXT NOT NULL,
    what TEXT NOT NULL,
    code TEXT NOT NULL,
    data_mb INTEGER,
    iccid TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL,
    refusals INTEGER NOT NULL DEFAULT 0,
    order_ref TEXT NOT NULL DEFAULT '',
    package_ref TEXT NOT NULL DEFAULT '',
    before_cents INTEGER,
    cost_cents INTEGER,
    asked_at TEXT NOT NULL,
    starts_at TEXT,
    ends_at TEXT,
    used90_at TEXT,
    message TEXT NOT NULL DEFAULT ''
  )`,
  'CREATE INDEX IF NOT EXISTS telebey_purchases_iccid ON telebey_purchases (iccid)',
  'CREATE INDEX IF NOT EXISTS telebey_purchases_order ON telebey_purchases (order_ref)',
  'CREATE INDEX IF NOT EXISTS telebey_purchases_state ON telebey_purchases (state)'
];

/** Reads them from the database. telebeyStore.ts does it before anybody can ask. `justFilledIn` are the keys that somebody saves right now. */
export async function loadSuppliers(db: Client, justFilledIn: string[] = []): Promise<void> {
  const next = new Map<AccountId, Saved>();
  for (const r of (await db.execute('SELECT * FROM telebey_suppliers')).rows) {
    const id = String(r.id);
    if (!hasAccount(id)) continue;
    let keys: Record<string, string> = {};
    try {
      const text = unseal('supplier keys', String(r.secrets), id);
      if (text) keys = JSON.parse(text);
    } catch (err) {
      await note('data.damaged', { target: `supplier keys ${id}`, details: { why: err instanceof Error ? err.message : '' } });
    }
    next.set(id, { keys, settings: { ...NEW, ...JSON.parse(String(r.settings_json)) }, account: String(r.account) });
  }
  const what = (from: Map<AccountId, Saved>) => JSON.stringify([...from].map(([id, s]) => [id, s.keys, s.settings.live]).sort());
  if (what(next) !== what(saved)) version++;
  saved = next;
  for (const id of Object.keys(ACCOUNTS) as AccountId[]) await noticeSwitch(db, id, justFilledIn);
}

/**
 * A test account and the live one know nothing of each other: not their eSIMs, their packages or their secrets. So on a switch everything
 * from the one before is put aside under a name of its own, and what was put aside from this one comes back.
 */
async function noticeSwitch(db: Client, id: AccountId, justFilledIn: string[]): Promise<void> {
  if (!hasKeys(id)) return;
  const now = accountOf(id);
  const before = saved.get(id)?.account ?? '';
  if (before === now) return;
  const stamp = new Date().toISOString();
  const steps: InStatement[] = [{
    sql: 'INSERT INTO telebey_suppliers (id, account, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET account = excluded.account, updated_at = excluded.updated_at',
    args: [id, now, stamp]
  }];
  if (before) {
    for (const table of ['telebey_sims', 'telebey_purchases']) {
      steps.push({ sql: `UPDATE ${table} SET supplier = ? WHERE supplier = ?`, args: [`${id}-${before}`, id] }, { sql: `UPDATE ${table} SET supplier = ? WHERE supplier = ?`, args: [id, `${id}-${now}`] });
    }
    steps.push({ sql: 'DELETE FROM telebey_supplier_packages WHERE supplier = ?', args: [id] });
    const renamed = (text: string): string => {
      const { [id]: mine, [`${id}-${now}`]: earlier, ...rest } = JSON.parse(text || '{}');
      return JSON.stringify({ ...rest, ...(mine !== undefined && { [`${id}-${before}`]: mine }), ...(earlier !== undefined && { [id]: earlier }) });
    };
    for (const p of (await db.execute('SELECT id, supplier_codes, supplier_costs FROM telebey_plans')).rows) {
      steps.push({ sql: 'UPDATE telebey_plans SET supplier_codes = ?, supplier_costs = ? WHERE id = ?', args: [renamed(String(p.supplier_codes)), renamed(String(p.supplier_costs)), p.id] });
    }
    // Reports are signed with a secret of the account itself.
    const s = saved.get(id);
    if (s) {
      const keys = { ...s.keys };
      const { webhookKey } = account(id);
      if (!justFilledIn.includes(webhookKey)) delete keys[webhookKey];
      const { endpoint, lastReport, ...settings } = s.settings;
      Object.assign(s, { keys, settings });
      steps.push({ sql: 'UPDATE telebey_suppliers SET secrets = ?, settings_json = ? WHERE id = ?', args: [seal('supplier keys', JSON.stringify(keys), id), JSON.stringify(settings), id] });
    }
  }
  await db.batch(steps, 'write');
  invalidateCache('plans:');
  saved.set(id, { keys: {}, settings: { ...NEW }, ...saved.get(id), account: now });
  version++;
}

const oneAtATime = inTurn();
/** Another server on the same database may have changed them. */
export const readAgain = (): Promise<void> => oneAtATime(async () => loadSuppliers(await openDb()));

/** Keeps what changed. An empty key takes that key away. */
export function saveSupplier(id: AccountId, change: { keys?: Record<string, string>; settings?: Partial<Settings> }): Promise<void> {
  return oneAtATime(async () => {
    const db = await openDb();
    const row = (await db.execute({ sql: 'SELECT secrets, settings_json FROM telebey_suppliers WHERE id = ?', args: [id] })).rows[0];
    const had = row?.secrets ? (JSON.parse(unseal('supplier keys', String(row.secrets), id)) as Record<string, string>) : {};
    const keys = Object.fromEntries(Object.entries({ ...had, ...change.keys }).filter(([, v]) => v));
    const settings = { ...NEW, ...(row ? JSON.parse(String(row.settings_json)) : {}), ...change.settings };
    await db.execute({
      sql: `INSERT INTO telebey_suppliers (id, secrets, settings_json, updated_at) VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET secrets = excluded.secrets, settings_json = excluded.settings_json, updated_at = excluded.updated_at`,
      args: [id, seal('supplier keys', JSON.stringify(keys), id), JSON.stringify(settings), new Date().toISOString()]
    });
    await loadSuppliers(db, Object.keys(change.keys ?? {}));
  });
}

/** Throws its keys away. Which account it was stays known, for when it comes back. */
export async function forgetSupplier(id: AccountId): Promise<void> {
  const gone = Object.fromEntries(Object.keys(saved.get(id)?.keys ?? {}).map((name) => [name, '']));
  await saveSupplier(id, { keys: gone, settings: { on: false, endpoint: undefined, lastReport: undefined } });
}

const reported = new Map<AccountId, number>();
/** A report came in with the right signature. Written down now and then, because they can come in by the hundred. */
export async function noteReport(id: string): Promise<void> {
  if (!hasAccount(id)) return;
  const last = reported.get(id) ?? 0;
  reported.set(id, Date.now());
  if (Date.now() - last > 600_000) await saveSupplier(id, { settings: { lastReport: new Date().toISOString() } });
}
export const lastReport = (id: AccountId): string | null => {
  const [here, kept] = [reported.get(id), saved.get(id)?.settings.lastReport];
  return here ? new Date(here).toISOString() : (kept ?? null);
};
