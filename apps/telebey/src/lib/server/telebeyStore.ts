import type { Client, Row } from '@libsql/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { PLANS } from '$lib/data/telebey';
import { acting, actingAdmin } from './acting';
import { openDb } from './db';
import { cached, invalidateCache } from './fastCache';
import { BUSINESS_TABLES, HOMENET_TABLES } from './moreTables';
import type { Owned } from './ownEmail';
import { note } from './securityLog';
import { activeSupplier, loadSuppliers, SUPPLIER_TABLES } from './supplier/settings';
import { seal, unseal } from './vault';

export interface ApiPlan {
  id: string;
  code: string;
  name: string;
  description: string;
  dataLabel: string;
  dataLimitMb: number; // -1 = unlimited
  priceCents: number;
  validityDays: number;
  features: string[];
  popular: boolean;
  isActive: boolean;
  sortOrder: number;
  /** A top-up adds data or days to a line that already runs. HomeNet is internet at one address, see homenet.ts. */
  kind: 'plan' | 'topup' | 'homenet';
  coverage: 'local' | 'regional' | 'global';
  /** Where it works. Empty means every country on the list. */
  countries: string[];
  /** What the first supplier calls this package, when somebody picked one. */
  supplierCode: string;
  /** The same for each supplier. Without one the server picks the package itself, and `-` means not there. See supplier/packages.ts. */
  supplierCodes: Record<string, string>;
  /** What it costs at suppliers that don't say so themselves, in cents. */
  supplierCosts: Record<string, number>;
  /** The network profile with its speed. Only for HomeNet. */
  profileId: string;
  createdAt: string;
  updatedAt: string;
}

export type SimType = 'physical' | 'esim';

export interface ApiSim {
  id: string;
  userId: string | null;
  userEmail: string;
  userName: string;
  iccid: string;
  imsi: string;
  msisdn: string;
  status: 'stock' | 'assigned' | 'pending' | 'active' | 'blocked'; // see simFlow.ts
  dataUsedMb: number;
  planId: string | null;
  planName: string | null;
  planDataLimitMb: number | null;
  apn: string;
  simType: SimType;
  activationCode: string; // eSIM only, LPA:1$…
  orderId: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  /** The customer's own name for it. */
  nickname: string;
  /** Taken off the account page by the customer. */
  hidden: boolean;
  /** When dataUsedMb was last measured or entered, and by whom. */
  usageAt: string | null;
  usageSource: '' | 'admin' | 'supplier';
  readingMb: number | null;
  /** Off at a supplier that bills by use, because the plan is over. That isn't blocked: it goes on after a renewal. */
  stoppedAt: string | null;
  /** Who we bought it from. Customers don't get to see this. */
  supplier: string;
  country: string;
  network: string;
  /** The company that pays for it. The person above is who uses it, or nobody yet. */
  businessId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Open5gsSubscriber {
  imsi: string;
  msisdn: string;
  subscriberStatus: number; // 0 = Service Granted, 1 = Operator Determined Barring
  operatorDeterminedBarring: number;
  networkAccessMode: number;
  /** K and OPc are in the database, locked. They only come out with `simKeys`. */
  hasKeys: boolean;
  amf: string;
  ambrDlValue: number;
  ambrDlUnit: number; // 1=Kbps, 2=Mbps, 3=Gbps
  ambrUlValue: number;
  ambrUlUnit: number;
  sliceSst: number; // 1=eMBB, 2=URLLC, 3=MIoT
  sliceSd: string;
  apn: string;
  sessionType: number; // 1=IPv4, 2=IPv6, 3=IPv4v6
  qosIndex: number; // 5QI / QCI (e.g. 9)
  arpPriority: number; // 1..15
  profileName: string;
  createdAt: string;
  updatedAt: string;
}

export interface Open5gsProfile {
  id: string;
  title: string;
  apn: string;
  sliceSst: number;
  sliceSd: string;
  qosIndex: number;
  arpPriority: number;
  ambrDlValue: number;
  ambrDlUnit: number;
  ambrUlValue: number;
  ambrUlUnit: number;
  subscriberStatus: number;
  createdAt: string;
}

export interface ApiOrderItem {
  id: string;
  productName: string;
  variantName: string;
  unitPrice: number;
  quantity: number;
  image?: string;
  simType?: SimType; // set when this line comes with a SIM
  renewSimId?: string; // set when this line renews or tops up an existing SIM
  topUp?: boolean; // with renewSimId: adds to the running period instead of starting a new one
  homeId?: string; // HomeNet: the address this line is for
  for?: ({ email: string; name: string } | null)[]; // for a company: who gets each line. Null: nobody yet
}

export interface Shipping {
  name: string;
  phone: string;
  address: string;
  city: string;
  postcode: string;
  country: string;
}

export interface ApiOrder {
  id: string;
  userId: string | null;
  userEmail: string;
  userName: string;
  items: ApiOrderItem[];
  totalCents: number;
  currency: string;
  status: 'processing' | 'paid' | 'fulfilled' | 'cancelled'; // processing = waiting for payment
  shipping: Shipping | null;
  tracking: string;
  stockTaken: boolean;
  paymentRef: string;
  refundedCents: number;
  /** Ordered for a company, by the person above. */
  businessId: string | null;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

let ready: Promise<void> | null = null;

function randomHex16(): string {
  return randomBytes(16).toString('hex').toUpperCase();
}

function parseJsonArray<T>(raw: unknown, fallback: T[] = []): T[] {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

async function ensureReady(): Promise<Client> {
  const db = await openDb();
  if (!ready) {
    ready = initSchema(db).catch((err) => {
      ready = null;
      throw err;
    });
  }
  await ready;
  return db;
}

/** The database, once its tables exist. */
export const getDb = ensureReady;

async function initSchema(db: Client): Promise<void> {
  await db.batch(
    [
      `CREATE TABLE IF NOT EXISTS telebey_plans (
        id TEXT PRIMARY KEY,
        code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        data_label TEXT NOT NULL DEFAULT '10GB',
        data_limit_mb INTEGER NOT NULL DEFAULT 10240,
        price_cents INTEGER NOT NULL DEFAULT 1500,
        validity_days INTEGER NOT NULL DEFAULT 30,
        features_json TEXT NOT NULL DEFAULT '[]',
        popular INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_sims (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        user_email TEXT NOT NULL DEFAULT '',
        user_name TEXT NOT NULL DEFAULT '',
        iccid TEXT UNIQUE NOT NULL,
        imsi TEXT UNIQUE NOT NULL,
        msisdn TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        data_used_mb INTEGER NOT NULL DEFAULT 0,
        plan_id TEXT,
        apn TEXT NOT NULL DEFAULT 'internet',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_subscribers (
        imsi TEXT PRIMARY KEY,
        msisdn TEXT NOT NULL DEFAULT '',
        subscriber_status INTEGER NOT NULL DEFAULT 0,
        operator_determined_barring INTEGER NOT NULL DEFAULT 0,
        network_access_mode INTEGER NOT NULL DEFAULT 0,
        k TEXT NOT NULL,
        opc TEXT NOT NULL,
        amf TEXT NOT NULL DEFAULT '8000',
        ambr_dl_value INTEGER NOT NULL DEFAULT 1,
        ambr_dl_unit INTEGER NOT NULL DEFAULT 3,
        ambr_ul_value INTEGER NOT NULL DEFAULT 1,
        ambr_ul_unit INTEGER NOT NULL DEFAULT 3,
        slice_sst INTEGER NOT NULL DEFAULT 1,
        slice_sd TEXT NOT NULL DEFAULT '',
        apn TEXT NOT NULL DEFAULT 'internet',
        session_type INTEGER NOT NULL DEFAULT 3,
        qos_index INTEGER NOT NULL DEFAULT 9,
        arp_priority INTEGER NOT NULL DEFAULT 8,
        profile_name TEXT NOT NULL DEFAULT '5G Standard eMBB',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_profiles (
        id TEXT PRIMARY KEY,
        title TEXT UNIQUE NOT NULL,
        apn TEXT NOT NULL DEFAULT 'internet',
        slice_sst INTEGER NOT NULL DEFAULT 1,
        slice_sd TEXT NOT NULL DEFAULT '',
        qos_index INTEGER NOT NULL DEFAULT 9,
        arp_priority INTEGER NOT NULL DEFAULT 8,
        ambr_dl_value INTEGER NOT NULL DEFAULT 1,
        ambr_dl_unit INTEGER NOT NULL DEFAULT 3,
        ambr_ul_value INTEGER NOT NULL DEFAULT 1,
        ambr_ul_unit INTEGER NOT NULL DEFAULT 3,
        subscriber_status INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_orders (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        user_email TEXT NOT NULL DEFAULT '',
        user_name TEXT NOT NULL DEFAULT '',
        items_json TEXT NOT NULL DEFAULT '[]',
        total_cents INTEGER NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'USD',
        status TEXT NOT NULL DEFAULT 'paid',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_audit_logs (
        id TEXT PRIMARY KEY,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        target TEXT NOT NULL DEFAULT '',
        details TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_usage (
        sim_id TEXT NOT NULL,
        day TEXT NOT NULL,
        country TEXT NOT NULL DEFAULT '',
        used_mb INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (sim_id, day, country)
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_notices (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        user_email TEXT NOT NULL DEFAULT '',
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        text TEXT NOT NULL,
        values_json TEXT NOT NULL DEFAULT '{}',
        sim_id TEXT,
        once TEXT UNIQUE NOT NULL,
        email TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        read_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_supplier_log (
        id TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        target TEXT NOT NULL DEFAULT '',
        ok INTEGER NOT NULL,
        handled INTEGER NOT NULL DEFAULT 0,
        message TEXT NOT NULL DEFAULT '',
        ms INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`,
      'CREATE TABLE IF NOT EXISTS telebey_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      `CREATE TABLE IF NOT EXISTS telebey_waitlist (
        email TEXT NOT NULL,
        country TEXT NOT NULL,
        language TEXT NOT NULL DEFAULT 'en',
        created_at TEXT NOT NULL,
        PRIMARY KEY (email, country)
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_payments (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        status TEXT NOT NULL,
        problem TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      'CREATE INDEX IF NOT EXISTS telebey_payments_order ON telebey_payments (order_id)',
      ...HOMENET_TABLES,
      ...BUSINESS_TABLES,
      ...SUPPLIER_TABLES
    ],
    'write'
  );

  await addColumns(db);
  await seedDefaults(db);
  await loadSuppliers(db);
}

/** Columns added after the first release. */
async function addColumns(db: Client): Promise<void> {
  const wanted: Record<string, [string, string][]> = {
    telebey_sims: [
      ['sim_type', "TEXT NOT NULL DEFAULT 'physical'"],
      ['activation_code', "TEXT NOT NULL DEFAULT ''"],
      ['service_name', "TEXT NOT NULL DEFAULT ''"],
      ['order_id', 'TEXT'],
      ['order_item', 'TEXT'],
      ['expires_at', 'TEXT'],
      ['activated_at', 'TEXT'],
      ['nickname', "TEXT NOT NULL DEFAULT ''"],
      ['hidden_at', 'TEXT'],
      ['extra_mb', 'INTEGER NOT NULL DEFAULT 0'], // top-ups in this period
      ['supplier_limit_mb', 'INTEGER'], // the allowance as the supplier reports it
      ['reading_mb', 'INTEGER'], // the counter at the last reading, which a renewal doesn't reset
      ['stopped_at', 'TEXT'], // when Telebey stopped it at a supplier that bills by use, because its plan was over
      ['usage_at', 'TEXT'],
      ['usage_source', "TEXT NOT NULL DEFAULT ''"],
      ['country', "TEXT NOT NULL DEFAULT ''"],
      ['network', "TEXT NOT NULL DEFAULT ''"],
      ['business_id', 'TEXT'],
      ['supplier', "TEXT NOT NULL DEFAULT ''"] // where it came from, so it stays there when SUPPLIER changes. Empty: whoever is connected
    ],
    telebey_plans: [
      ['kind', "TEXT NOT NULL DEFAULT 'plan'"],
      ['coverage', "TEXT NOT NULL DEFAULT 'local'"],
      ['countries_json', "TEXT NOT NULL DEFAULT '[]'"],
      ['supplier_code', "TEXT NOT NULL DEFAULT ''"], // before supplier_codes
      ['supplier_codes', "TEXT NOT NULL DEFAULT '{}'"], // the name of this package at each supplier
      ['supplier_costs', "TEXT NOT NULL DEFAULT '{}'"], // what it costs there, for those that don't say
      ['profile_id', "TEXT NOT NULL DEFAULT ''"]
    ],
    telebey_orders: [
      ['shipping_json', 'TEXT'],
      ['payment_ref', "TEXT NOT NULL DEFAULT ''"],
      ['tracking', "TEXT NOT NULL DEFAULT ''"],
      ['stock_taken', 'INTEGER NOT NULL DEFAULT 0'],
      ['refunded_cents', 'INTEGER NOT NULL DEFAULT 0'],
      ['request_key', 'TEXT'], // the same for the same cart sent twice
      ['business_id', 'TEXT']
    ],
    telebey_supplier_log: [
      ['ref', "TEXT NOT NULL DEFAULT ''"], // what is needed to do it again: the order and its item
      ['tries', 'INTEGER NOT NULL DEFAULT 1'],
      ['last_at', 'TEXT'],
      ['supplier', "TEXT NOT NULL DEFAULT ''"],
      ['told_at', 'TEXT'] // when somebody heard that a customer is waiting for this
    ]
  };
  for (const [table, columns] of Object.entries(wanted)) {
    const have = new Set((await db.execute(`PRAGMA table_info(${table})`)).rows.map((r) => String(r.name)));
    for (const [name, type] of columns) {
      if (have.has(name)) continue;
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
      // Every SIM that existed before was switched on when it was created.
      if (name === 'activated_at') await db.execute('UPDATE telebey_sims SET activated_at = created_at');
      // Data entered by hand before readings had a time.
      if (name === 'usage_source') await db.execute("UPDATE telebey_sims SET usage_at = updated_at, usage_source = 'admin' WHERE data_used_mb > 0");
      if (name === 'coverage') await db.execute("UPDATE telebey_plans SET coverage = 'global' WHERE id = 'plan-explorer'");
      if (name === 'supplier' && table === 'telebey_sims') await db.execute({ sql: 'UPDATE telebey_sims SET supplier = ?', args: [activeSupplier()] });
      if (name === 'supplier_codes') await db.execute({ sql: "UPDATE telebey_plans SET supplier_codes = json_object(?, supplier_code) WHERE supplier_code <> ''", args: [activeSupplier()] });
    }
  }
  await db.execute("CREATE UNIQUE INDEX IF NOT EXISTS telebey_orders_request ON telebey_orders (user_id, request_key) WHERE status <> 'cancelled'");
  await db.batch(
    [
      'CREATE INDEX IF NOT EXISTS idx_telebey_plans_active_sort ON telebey_plans (is_active, sort_order, price_cents)',
      'CREATE INDEX IF NOT EXISTS idx_telebey_orders_user_created ON telebey_orders (user_id, created_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_telebey_sims_user_status ON telebey_sims (user_id, status)',
      'CREATE INDEX IF NOT EXISTS idx_telebey_sims_order ON telebey_sims (order_id)',
      'CREATE INDEX IF NOT EXISTS idx_telebey_notices_user_read ON telebey_notices (user_id, read_at)'
    ],
    'write'
  );
}

const insertPlan = (p: (typeof PLANS)[number], order: number, now: string) => ({
  sql: `INSERT OR IGNORE INTO telebey_plans
    (id, code, name, description, data_label, data_limit_mb, price_cents, validity_days, features_json, popular, is_active, sort_order, created_at, updated_at, coverage, countries_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  args: [
    p.id, p.code, p.name, p.description, p.data, p.limitMb ?? 10240, Math.round(p.price * 100), p.days ?? 30,
    JSON.stringify(p.features), p.popular ? 1 : 0, p.hidden ? 0 : 1, order, now, now, p.coverage ?? 'local',
    JSON.stringify(p.countries ?? [])
  ]
});

/**
 * A new database gets every starter plan. An older one gets the changes to them once. What somebody edited or
 * deleted in Admin stays as it is: an untouched row still has the time it was made as its last change.
 */
async function seedPlans(db: Client, now: string): Promise<void> {
  if ((await db.execute("SELECT 1 FROM telebey_meta WHERE key = 'plans_2'")).rows.length === 0) {
    const untouched = new Set((await db.execute('SELECT id FROM telebey_plans WHERE updated_at = created_at')).rows.map((r) => String(r.id)));
    const isNew = Number((await db.execute('SELECT COUNT(*) AS c FROM telebey_plans')).rows[0]?.c ?? 0) === 0;
    await db.batch(
      [
        ...PLANS.flatMap((p, i) => {
          if (isNew) return [insertPlan(p, i + 1, now)];
          // Somebody who replaced the starter plans with their own doesn't get new ones.
          if (p.id === 'plan-trip' || p.id === 'plan-traveller') return untouched.has('plan-starter') || untouched.has('plan-explorer') ? [insertPlan(p, i + 1, now)] : [];
          if (!untouched.has(p.id)) return [];
          return [{
            sql: 'UPDATE telebey_plans SET description = ?, features_json = ?, popular = ?, is_active = ?, sort_order = ? WHERE id = ?',
            args: [p.description, JSON.stringify(p.features), p.popular ? 1 : 0, p.hidden ? 0 : 1, i + 1, p.id]
          }];
        }),
        { sql: "INSERT OR IGNORE INTO telebey_meta (key, value) VALUES ('plans_2', ?)", args: [now] }
      ],
      'write'
    );
  }
  // Ensure regional UAE, Saudi Arabia, GCC, and Europe eSIM packages exist once without overwriting admin edits.
  const regionalIds = new Set(['plan-uae', 'plan-saudi', 'plan-gcc', 'plan-europe']);
  if ((await db.execute("SELECT 1 FROM telebey_meta WHERE key = 'plans_3_regional'")).rows.length === 0) {
    await db.batch(
      [
        ...PLANS.filter((p) => regionalIds.has(p.id)).map((p, i) => insertPlan(p, i + 1, now)),
        { sql: "INSERT OR IGNORE INTO telebey_meta (key, value) VALUES ('plans_3_regional', ?)", args: [now] }
      ],
      'write'
    );
  }
  // An older database now had two plans on the same place in the list, and two with "Our pick". What Admin chose wins from what we started with.
  if ((await db.execute("SELECT 1 FROM telebey_meta WHERE key = 'plans_4'")).rows.length === 0) {
    const plans = (await db.execute("SELECT id, sort_order, popular, updated_at = created_at AS untouched FROM telebey_plans WHERE kind = 'plan'")).rows;
    const others = plans.filter((r) => !regionalIds.has(String(r.id)));
    const same = plans.some((r) => regionalIds.has(String(r.id)) && r.untouched && others.some((o) => o.sort_order === r.sort_order));
    const picks = plans.filter((r) => r.popular);
    const pick = picks.find((r) => !r.untouched) ?? picks.find((r) => r.id === 'plan-uae') ?? picks[0];
    await db.batch(
      [
        ...(same ? others.map((o) => ({ sql: 'UPDATE telebey_plans SET sort_order = ? WHERE id = ?', args: [Number(o.sort_order) + regionalIds.size, o.id] })) : []),
        ...picks.filter((r) => r.untouched && r !== pick).map((r) => ({ sql: 'UPDATE telebey_plans SET popular = 0 WHERE id = ?', args: [r.id] })),
        { sql: "INSERT OR IGNORE INTO telebey_meta (key, value) VALUES ('plans_4', ?)", args: [now] }
      ],
      'write'
    );
  }
}

async function seedDefaults(db: Client): Promise<void> {
  const now = new Date().toISOString();

  await seedPlans(db, now);

  // The example promised twice the speed in its name.
  await db.execute("UPDATE telebey_profiles SET ambr_dl_value = 1 WHERE id = 'prof-fwa' AND title = 'HomeNet FWA 1Gbps' AND ambr_dl_value = 2 AND ambr_dl_unit = 3");

  const profileCount = Number((await db.execute('SELECT COUNT(*) AS c FROM telebey_profiles')).rows[0]?.c ?? 0);
  if (profileCount === 0) {
    const seedProfiles = [
      { id: 'prof-embb', title: '5G Standard eMBB', apn: 'internet', sst: 1, sd: '', qos: 9, arp: 8, dlV: 500, dlU: 2, ulV: 250, ulU: 2 },
      { id: 'prof-unlimited', title: '5G Unlimited Pro', apn: 'internet', sst: 1, sd: '000001', qos: 6, arp: 4, dlV: 1, dlU: 3, ulV: 1, ulU: 3 },
      { id: 'prof-fwa', title: 'HomeNet FWA 1Gbps', apn: 'fwa.telebey', sst: 1, sd: '000002', qos: 5, arp: 3, dlV: 1, dlU: 3, ulV: 1, ulU: 3 }
    ];
    for (const pr of seedProfiles) {
      await db.execute({
        sql: `INSERT OR IGNORE INTO telebey_profiles
          (id, title, apn, slice_sst, slice_sd, qos_index, arp_priority, ambr_dl_value, ambr_dl_unit, ambr_ul_value, ambr_ul_unit, subscriber_status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        args: [pr.id, pr.title, pr.apn, pr.sst, pr.sd, pr.qos, pr.arp, pr.dlV, pr.dlU, pr.ulV, pr.ulU, now]
      });
    }
  }
}

const codesOf = <T extends string | number>(value: unknown): Record<string, T> => {
  try { return JSON.parse(String(value || '{}')); } catch { return {}; }
};

function rowToPlan(r: Row): ApiPlan {
  return {
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    description: String(r.description ?? ''),
    dataLabel: String(r.data_label ?? ''),
    dataLimitMb: Number(r.data_limit_mb ?? 0),
    priceCents: Number(r.price_cents ?? 0),
    validityDays: Number(r.validity_days ?? 30),
    features: parseJsonArray<string>(r.features_json, []),
    popular: Number(r.popular ?? 0) === 1,
    isActive: Number(r.is_active ?? 1) === 1,
    sortOrder: Number(r.sort_order ?? 0),
    kind: r.kind === 'topup' || r.kind === 'homenet' ? r.kind : 'plan',
    coverage: r.coverage === 'regional' || r.coverage === 'global' ? r.coverage : 'local',
    countries: parseJsonArray<string>(r.countries_json, []),
    supplierCode: codesOf<string>(r.supplier_codes)[activeSupplier()] ?? '',
    supplierCodes: codesOf<string>(r.supplier_codes),
    supplierCosts: codesOf<number>(r.supplier_costs),
    profileId: String(r.profile_id ?? ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

/** Data for this period: what the supplier says, else the plan plus top-ups. -1 is unlimited, null is unknown. */
function allowance(r: Row): number | null {
  if (r.supplier_limit_mb !== null && r.supplier_limit_mb !== undefined) return Number(r.supplier_limit_mb);
  if (r.plan_data_limit_mb === null || r.plan_data_limit_mb === undefined) return null;
  const plan = Number(r.plan_data_limit_mb);
  return plan < 0 ? plan : plan + Number(r.extra_mb ?? 0);
}

/** Something that was changed in the database doesn't open any more. That is in the log, and doesn't take a whole list down. */
function opened(purpose: string, value: string, about: string): string {
  try {
    return unseal(purpose, value, about);
  } catch (err) {
    void note('data.damaged', { target: `${purpose} ${about}`, details: { why: err instanceof Error ? err.message : '' } });
    return '';
  }
}

function rowToSim(r: Row): ApiSim {
  return {
    id: String(r.id),
    userId: r.user_id ? String(r.user_id) : null,
    userEmail: String(r.user_email ?? ''),
    userName: String(r.user_name ?? ''),
    iccid: String(r.iccid),
    imsi: String(r.imsi).startsWith('none:') ? '' : String(r.imsi),
    msisdn: String(r.msisdn ?? ''),
    status: (String(r.status) as ApiSim['status']) || 'active',
    dataUsedMb: Number(r.data_used_mb ?? 0),
    planId: r.plan_id ? String(r.plan_id) : null,
    planName: r.plan_name ? String(r.plan_name) : r.service_name ? String(r.service_name) : null,
    planDataLimitMb: allowance(r),
    apn: String(r.apn ?? 'internet'),
    simType: r.sim_type === 'esim' ? 'esim' : 'physical',
    activationCode: opened('esim codes', String(r.activation_code ?? ''), String(r.iccid)),
    orderId: r.order_id ? String(r.order_id) : null,
    activatedAt: r.activated_at ? String(r.activated_at) : null,
    expiresAt: r.expires_at ? String(r.expires_at) : null,
    nickname: String(r.nickname ?? ''),
    hidden: !!r.hidden_at,
    usageAt: r.usage_at ? String(r.usage_at) : null,
    usageSource: String(r.usage_source ?? '') as ApiSim['usageSource'],
    readingMb: r.reading_mb === null || r.reading_mb === undefined ? null : Number(r.reading_mb),
    stoppedAt: r.stopped_at ? String(r.stopped_at) : null,
    supplier: String(r.supplier ?? ''),
    country: String(r.country ?? ''),
    network: String(r.network ?? ''),
    businessId: r.business_id ? String(r.business_id) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

function rowToSubscriber(r: Row): Open5gsSubscriber {
  return {
    imsi: String(r.imsi),
    msisdn: String(r.msisdn ?? ''),
    subscriberStatus: Number(r.subscriber_status ?? 0),
    operatorDeterminedBarring: Number(r.operator_determined_barring ?? 0),
    networkAccessMode: Number(r.network_access_mode ?? 0),
    hasKeys: !!r.k && !!r.opc,
    amf: String(r.amf ?? '8000'),
    ambrDlValue: Number(r.ambr_dl_value ?? 1),
    ambrDlUnit: Number(r.ambr_dl_unit ?? 3),
    ambrUlValue: Number(r.ambr_ul_value ?? 1),
    ambrUlUnit: Number(r.ambr_ul_unit ?? 3),
    sliceSst: Number(r.slice_sst ?? 1),
    sliceSd: String(r.slice_sd ?? ''),
    apn: String(r.apn ?? 'internet'),
    sessionType: Number(r.session_type ?? 3),
    qosIndex: Number(r.qos_index ?? 9),
    arpPriority: Number(r.arp_priority ?? 8),
    profileName: String(r.profile_name ?? ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

function rowToProfile(r: Row): Open5gsProfile {
  return {
    id: String(r.id),
    title: String(r.title),
    apn: String(r.apn ?? 'internet'),
    sliceSst: Number(r.slice_sst ?? 1),
    sliceSd: String(r.slice_sd ?? ''),
    qosIndex: Number(r.qos_index ?? 9),
    arpPriority: Number(r.arp_priority ?? 8),
    ambrDlValue: Number(r.ambr_dl_value ?? 1),
    ambrDlUnit: Number(r.ambr_dl_unit ?? 3),
    ambrUlValue: Number(r.ambr_ul_value ?? 1),
    ambrUlUnit: Number(r.ambr_ul_unit ?? 3),
    subscriberStatus: Number(r.subscriber_status ?? 0),
    createdAt: String(r.created_at)
  };
}

function rowToOrder(r: Row): ApiOrder {
  return {
    id: String(r.id),
    userId: r.user_id ? String(r.user_id) : null,
    userEmail: String(r.user_email ?? ''),
    userName: String(r.user_name ?? ''),
    items: parseJsonArray<ApiOrderItem>(r.items_json, []),
    totalCents: Number(r.total_cents ?? 0),
    currency: String(r.currency ?? 'USD'),
    status: (String(r.status) as ApiOrder['status']) || 'processing',
    shipping: r.shipping_json ? (JSON.parse(String(r.shipping_json)) as Shipping) : null,
    tracking: String(r.tracking ?? ''),
    stockTaken: Number(r.stock_taken ?? 0) === 1,
    paymentRef: String(r.payment_ref ?? ''),
    refundedCents: Number(r.refunded_cents ?? 0),
    businessId: r.business_id ? String(r.business_id) : null,
    createdAt: String(r.created_at)
  };
}

export async function logAudit(actor: string, action: string, target: string, details: string): Promise<void> {
  const admin = actor === 'admin' ? actingAdmin() : null;
  // The server does some things by itself, such as closing a line that ran out.
  if (actor === 'admin') actor = admin?.name ?? 'server';
  // This table can be changed by whoever gets into the database. The security log shows when a line was.
  if (admin) void note('admin.audit', { who: admin.name, address: acting.getStore()?.address, target, details: { action, details } });
  const db = await ensureReady();
  await db.execute({
    sql: 'INSERT INTO telebey_audit_logs (id, actor, action, target, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    args: [randomUUID(), actor, action, target, details, new Date().toISOString()]
  });
}

// ─── Plans ──────────────────────────────────────────────────────────────────

/** A plan as anybody may see it: not what we pay for it, or to whom. */
export function forEverybody({ supplierCode, supplierCodes, supplierCosts, ...plan }: ApiPlan) {
  return plan;
}

/** Every package. Customers choose from the ones with kind `plan`; top-ups are for a line they already have. */
export async function listPlans(includeInactive = false): Promise<ApiPlan[]> {
  if (!includeInactive) {
    const active = await cached('plans:active', 30_000, async () => {
      const db = await ensureReady();
      const res = await db.execute('SELECT * FROM telebey_plans WHERE is_active = 1 ORDER BY sort_order ASC, price_cents ASC');
      return res.rows.map(rowToPlan);
    });
    return structuredClone(active);
  }
  const db = await ensureReady();
  const res = await db.execute('SELECT * FROM telebey_plans ORDER BY sort_order ASC, price_cents ASC');
  return res.rows.map(rowToPlan);
}

export async function getPlan(id: string): Promise<ApiPlan | null> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_plans WHERE id = ? OR code = ?', args: [id, id] });
  return res.rows[0] ? rowToPlan(res.rows[0]) : null;
}

/** `supplierCode` is short for the package at the first supplier, so there has to be one. */
function needSupplier(input: Partial<ApiPlan>): void {
  if (input.supplierCode && !activeSupplier()) throw new Error('Connect a supplier first, and then pick its package.');
}

/** What createPlan and updatePlan save besides the older columns. */
async function savePackage(id: string, input: Partial<ApiPlan>): Promise<void> {
  const db = await ensureReady();
  const set = (column: string, value: string) => db.execute({ sql: `UPDATE telebey_plans SET ${column} = ? WHERE id = ?`, args: [value, id] });
  if (input.kind !== undefined) await set('kind', input.kind === 'topup' || input.kind === 'homenet' ? input.kind : 'plan');
  if (input.profileId !== undefined) await set('profile_id', String(input.profileId).trim().slice(0, 120));
  if (input.coverage !== undefined) await set('coverage', input.coverage === 'regional' || input.coverage === 'global' ? input.coverage : 'local');
  if (Array.isArray(input.countries)) await set('countries_json', JSON.stringify(input.countries.map((c) => String(c).trim().slice(0, 80)).filter(Boolean).slice(0, 250)));
  const codes = { ...input.supplierCodes, ...(input.supplierCode !== undefined && activeSupplier() && { [activeSupplier()]: input.supplierCode }) };
  // What isn't named stays as it is, and an empty one goes.
  const keep = async (column: 'supplier_codes' | 'supplier_costs', change: Record<string, string | number | null>) => {
    if (!Object.keys(change).length) return;
    const had = codesOf((await db.execute({ sql: `SELECT ${column} FROM telebey_plans WHERE id = ?`, args: [id] })).rows[0]?.[column]);
    await set(column, JSON.stringify(Object.fromEntries(Object.entries({ ...had, ...change }).filter(([, v]) => v !== '' && v !== null))));
  };
  await keep('supplier_codes', Object.fromEntries(Object.entries(codes).map(([at, code]) => [at, String(code).trim().slice(0, 200)])));
  await keep('supplier_costs', { ...input.supplierCosts });
}

export async function createPlan(input: Partial<ApiPlan>, actor = 'admin'): Promise<ApiPlan> {
  const db = await ensureReady();
  const now = new Date().toISOString();
  const name = String(input.name ?? '').trim();
  if (!name) throw new Error('Plan name is required.');
  needSupplier(input);
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `plan_${Date.now()}`;
  const id = input.id?.trim() || `plan-${slug}-${randomBytes(2).toString('hex')}`;
  const code = input.code?.trim() || `${slug}_${randomBytes(2).toString('hex')}`;
  const dataLimitMb = Number.isFinite(Number(input.dataLimitMb)) ? Number(input.dataLimitMb) : 10240;
  const dataLabel =
    String(input.dataLabel ?? '').trim() ||
    (dataLimitMb < 0 ? 'Unlimited' : dataLimitMb >= 1024 ? `${Math.round(dataLimitMb / 1024)}GB` : `${dataLimitMb}MB`);
  const priceCents = Math.max(0, Math.round(Number(input.priceCents ?? 1500)));
  // A top-up may add only data, and so no days.
  const validityDays = Math.max(input.kind === 'topup' ? 0 : 1, Math.round(Number(input.validityDays ?? 30)));
  const features = Array.isArray(input.features) ? input.features.map((f) => String(f).trim()).filter(Boolean) : [];
  const popular = input.popular ? 1 : 0;
  const isActive = input.isActive === false ? 0 : 1;
  const sortOrder = Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : 10;

  await db.execute({
    sql: `INSERT INTO telebey_plans
      (id, code, name, description, data_label, data_limit_mb, price_cents, validity_days, features_json, popular, is_active, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, code, name, String(input.description ?? '').trim(), dataLabel, dataLimitMb, priceCents, validityDays, JSON.stringify(features), popular, isActive, sortOrder, now, now]
  });

  await savePackage(id, input);
  invalidateCache('plans:');
  await logAudit(actor, 'CREATE_PLAN', id, `Created plan ${name} ($${(priceCents / 100).toFixed(2)} / ${dataLabel})`);
  return (await getPlan(id))!;
}

export async function updatePlan(id: string, input: Partial<ApiPlan>, actor = 'admin'): Promise<ApiPlan | null> {
  const existing = await getPlan(id);
  if (!existing) return null;
  needSupplier(input);
  const db = await ensureReady();
  const now = new Date().toISOString();

  const name = input.name !== undefined ? String(input.name).trim() || existing.name : existing.name;
  const description = input.description !== undefined ? String(input.description).trim() : existing.description;
  const dataLimitMb = input.dataLimitMb !== undefined ? Number(input.dataLimitMb) : existing.dataLimitMb;
  const dataLabel =
    input.dataLabel !== undefined
      ? String(input.dataLabel).trim() || (dataLimitMb < 0 ? 'Unlimited' : `${Math.round(dataLimitMb / 1024)}GB`)
      : existing.dataLabel;
  const priceCents = input.priceCents !== undefined ? Math.max(0, Math.round(Number(input.priceCents))) : existing.priceCents;
  const validityDays = input.validityDays !== undefined ? Math.max((input.kind ?? existing.kind) === 'topup' ? 0 : 1, Math.round(Number(input.validityDays))) : existing.validityDays;
  const features = input.features !== undefined ? input.features.map((f) => String(f).trim()).filter(Boolean) : existing.features;
  const popular = input.popular !== undefined ? (input.popular ? 1 : 0) : existing.popular ? 1 : 0;
  const isActive = input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.isActive ? 1 : 0;
  const sortOrder = input.sortOrder !== undefined ? Number(input.sortOrder) : existing.sortOrder;

  await db.execute({
    sql: `UPDATE telebey_plans SET
      name = ?, description = ?, data_label = ?, data_limit_mb = ?, price_cents = ?, validity_days = ?,
      features_json = ?, popular = ?, is_active = ?, sort_order = ?, updated_at = ?
      WHERE id = ?`,
    args: [name, description, dataLabel, dataLimitMb, priceCents, validityDays, JSON.stringify(features), popular, isActive, sortOrder, now, existing.id]
  });

  await savePackage(existing.id, input);
  invalidateCache('plans:');
  await logAudit(actor, 'UPDATE_PLAN', existing.id, `Updated plan ${name}`);
  return await getPlan(existing.id);
}

export async function deletePlan(id: string, actor = 'admin'): Promise<boolean> {
  const existing = await getPlan(id);
  if (!existing) return false;
  const db = await ensureReady();
  await db.execute({ sql: 'DELETE FROM telebey_plans WHERE id = ?', args: [existing.id] });
  invalidateCache('plans:');
  await logAudit(actor, 'DELETE_PLAN', existing.id, `Removed plan ${existing.name}`);
  return true;
}

// ─── SIMs & eSIMs ───────────────────────────────────────────────────────────

/**
 * What Admin gave to an email address belongs to nobody yet. The first one who shows up with that address, checked, becomes the
 * owner. After that only the account counts.
 */
export const OWNED = (table = '') => `(${table}user_id = ? OR (${table}user_id IS NULL AND ? != '' AND lower(${table}user_email) = lower(?)))`;
async function claim(table: 'telebey_sims' | 'telebey_orders', rows: Row[], userId: string): Promise<void> {
  const loose = rows.filter((r) => r.user_id === null).map((r) => String(r.id));
  if (!loose.length) return;
  const db = await ensureReady();
  await db.execute({ sql: `UPDATE ${table} SET user_id = ? WHERE user_id IS NULL AND id IN (${loose.map(() => '?').join(', ')})`, args: [userId, ...loose] });
  await logAudit(userId, 'CLAIM', loose.join(' ').slice(0, 300), 'Was given to this customer’s email address');
}

/** Every line, or the ones of one member that they didn't take off their page. */
export async function listSims(of?: Owned): Promise<ApiSim[]> {
  const db = await ensureReady();
  let sql = `SELECT s.*, p.name AS plan_name, p.data_limit_mb AS plan_data_limit_mb
    FROM telebey_sims s
    LEFT JOIN telebey_plans p ON p.id = s.plan_id`;
  const args: string[] = [];
  if (of) {
    sql += ` WHERE s.hidden_at IS NULL AND ${OWNED('s.')}`;
    args.push(of.userId, of.userEmail, of.userEmail);
  }
  sql += ' ORDER BY s.created_at DESC';
  const res = await db.execute({ sql, args });
  if (of) await claim('telebey_sims', res.rows, of.userId);
  return res.rows.map(rowToSim);
}

/** Every line that these companies pay for, whoever uses it. */
export async function listBusinessSims(businessIds: string[]): Promise<ApiSim[]> {
  if (!businessIds.length) return [];
  const res = await (await ensureReady()).execute({
    sql: `SELECT s.*, p.name AS plan_name, p.data_limit_mb AS plan_data_limit_mb
      FROM telebey_sims s LEFT JOIN telebey_plans p ON p.id = s.plan_id
      WHERE s.business_id IN (${businessIds.map(() => '?').join()}) ORDER BY s.created_at DESC`,
    args: businessIds
  });
  return res.rows.map(rowToSim);
}

/** Admin sees that there is a code to install an eSIM with, not the code. Whoever has that has the line. */
export const forAdmin = (sim: ApiSim): ApiSim & { hasCode: boolean } => ({ ...sim, activationCode: '', hasCode: !!sim.activationCode });

export async function getSim(id: string): Promise<ApiSim | null> {
  const db = await ensureReady();
  const res = await db.execute({
    sql: `SELECT s.*, p.name AS plan_name, p.data_limit_mb AS plan_data_limit_mb
      FROM telebey_sims s LEFT JOIN telebey_plans p ON p.id = s.plan_id
      WHERE s.id = ? OR s.iccid = ? OR s.imsi = ?`,
    args: [id, id, id]
  });
  return res.rows[0] ? rowToSim(res.rows[0]) : null;
}

export async function deleteSim(id: string, actor = 'admin'): Promise<boolean> {
  const existing = await getSim(id);
  if (!existing) return false;
  if (existing.status !== 'stock' && existing.status !== 'blocked') throw new Error('This SIM belongs to a customer. Block it first.');
  const db = await ensureReady();
  await db.execute({ sql: 'DELETE FROM telebey_sims WHERE id = ?', args: [existing.id] });
  await logAudit(actor, 'DELETE_SIM', existing.id, `Deleted SIM ${existing.iccid} (IMSI ${existing.imsi})`);
  return true;
}

// ─── Open5GS Subscribers (isp.router-dashboard) ─────────────────────────────

export async function listSubscribers(): Promise<Open5gsSubscriber[]> {
  const db = await ensureReady();
  const res = await db.execute('SELECT * FROM telebey_subscribers ORDER BY imsi ASC');
  return res.rows.map(rowToSubscriber);
}

export async function getSubscriber(imsi: string): Promise<Open5gsSubscriber | null> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_subscribers WHERE imsi = ?', args: [imsi] });
  return res.rows[0] ? rowToSubscriber(res.rows[0]) : null;
}

/** The secret keys of a SIM, for whoever puts the line in the core. */
export async function simKeys(imsi: string): Promise<{ k: string; opc: string } | null> {
  const [r] = (await (await ensureReady()).execute({ sql: 'SELECT k, opc FROM telebey_subscribers WHERE imsi = ?', args: [imsi] })).rows;
  if (!r) return null;
  const keys = { k: opened('sim keys', String(r.k), `${imsi} k`), opc: opened('sim keys', String(r.opc), `${imsi} opc`) };
  if (!keys.k || !keys.opc) throw new Error('These keys don’t open. Somebody changed them in the database. Put them in again.');
  return keys;
}

/** Locked, or null to keep the one that is there. A new line without keys gets new ones. */
function newKey(name: 'k' | 'opc', given: unknown, imsi: string, isNew: boolean): string | null {
  const key = String(given ?? '').replace(/\s/g, '').toUpperCase();
  if (key && !/^[0-9A-F]{32}$/.test(key)) throw new Error('K and OPc must both be 32 hex characters.');
  return key || isNew ? seal('sim keys', key || randomHex16(), `${imsi} ${name}`) : null;
}

export async function upsertSubscriber(input: Partial<Omit<Open5gsSubscriber, 'hasKeys'>> & { imsi: string; k?: string; opc?: string }, actor = 'admin'): Promise<Open5gsSubscriber> {
  const db = await ensureReady();
  const now = new Date().toISOString();
  const imsi = String(input.imsi || '').replace(/\s+/g, '');
  if (!/^\d{14,15}$/.test(imsi)) throw new Error('IMSI must be 14–15 digits.');

  const existing = await getSubscriber(imsi);
  const k = newKey('k', input.k, imsi, !existing);
  const opc = newKey('opc', input.opc, imsi, !existing);
  const amf = (input.amf || existing?.amf || '8000').toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 4) || '8000';

  const row = {
    imsi,
    msisdn: input.msisdn !== undefined ? String(input.msisdn).trim() : existing?.msisdn ?? '',
    subscriberStatus: input.subscriberStatus !== undefined ? Number(input.subscriberStatus) : existing?.subscriberStatus ?? 0,
    operatorDeterminedBarring: input.operatorDeterminedBarring !== undefined ? Number(input.operatorDeterminedBarring) : existing?.operatorDeterminedBarring ?? 0,
    networkAccessMode: input.networkAccessMode !== undefined ? Number(input.networkAccessMode) : existing?.networkAccessMode ?? 0,
    k,
    opc,
    amf,
    ambrDlValue: input.ambrDlValue !== undefined ? Math.max(1, Number(input.ambrDlValue)) : existing?.ambrDlValue ?? 1,
    ambrDlUnit: input.ambrDlUnit !== undefined ? Number(input.ambrDlUnit) : existing?.ambrDlUnit ?? 3,
    ambrUlValue: input.ambrUlValue !== undefined ? Math.max(1, Number(input.ambrUlValue)) : existing?.ambrUlValue ?? 1,
    ambrUlUnit: input.ambrUlUnit !== undefined ? Number(input.ambrUlUnit) : existing?.ambrUlUnit ?? 3,
    sliceSst: input.sliceSst !== undefined ? Number(input.sliceSst) : existing?.sliceSst ?? 1,
    sliceSd: input.sliceSd !== undefined ? String(input.sliceSd).trim() : existing?.sliceSd ?? '',
    apn: (input.apn !== undefined ? String(input.apn).trim() : existing?.apn) || 'internet',
    sessionType: input.sessionType !== undefined ? Number(input.sessionType) : existing?.sessionType ?? 3,
    qosIndex: input.qosIndex !== undefined ? Number(input.qosIndex) : existing?.qosIndex ?? 9,
    arpPriority: input.arpPriority !== undefined ? Number(input.arpPriority) : existing?.arpPriority ?? 8,
    profileName: input.profileName !== undefined ? String(input.profileName).trim() : existing?.profileName ?? '5G Standard eMBB'
  };

  if (existing) {
    await db.execute({
      sql: `UPDATE telebey_subscribers SET
        msisdn = ?, subscriber_status = ?, operator_determined_barring = ?, network_access_mode = ?,
        k = COALESCE(?, k), opc = COALESCE(?, opc), amf = ?, ambr_dl_value = ?, ambr_dl_unit = ?, ambr_ul_value = ?, ambr_ul_unit = ?,
        slice_sst = ?, slice_sd = ?, apn = ?, session_type = ?, qos_index = ?, arp_priority = ?, profile_name = ?, updated_at = ?
        WHERE imsi = ?`,
      args: [
        row.msisdn, row.subscriberStatus, row.operatorDeterminedBarring, row.networkAccessMode,
        row.k, row.opc, row.amf, row.ambrDlValue, row.ambrDlUnit, row.ambrUlValue, row.ambrUlUnit,
        row.sliceSst, row.sliceSd, row.apn, row.sessionType, row.qosIndex, row.arpPriority, row.profileName, now, imsi
      ]
    });
    // Sync bar/grant status back to matching SIM if present
    await db.execute({
      sql: 'UPDATE telebey_sims SET status = ?, updated_at = ? WHERE imsi = ? AND status IN (\'active\', \'blocked\') AND activated_at IS NOT NULL',
      args: [row.subscriberStatus === 0 ? 'active' : 'blocked', now, imsi]
    });
    await logAudit(actor, 'UPDATE_SUBSCRIBER', imsi, `Updated Open5GS subscriber IMSI=${imsi} APN=${row.apn} SST=${row.sliceSst} 5QI=${row.qosIndex}${k || opc ? ', with new keys' : ''}`);
  } else {
    await db.execute({
      sql: `INSERT INTO telebey_subscribers
        (imsi, msisdn, subscriber_status, operator_determined_barring, network_access_mode, k, opc, amf, ambr_dl_value, ambr_dl_unit, ambr_ul_value, ambr_ul_unit, slice_sst, slice_sd, apn, session_type, qos_index, arp_priority, profile_name, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        imsi, row.msisdn, row.subscriberStatus, row.operatorDeterminedBarring, row.networkAccessMode,
        row.k, row.opc, row.amf, row.ambrDlValue, row.ambrDlUnit, row.ambrUlValue, row.ambrUlUnit,
        row.sliceSst, row.sliceSd, row.apn, row.sessionType, row.qosIndex, row.arpPriority, row.profileName, now, now
      ]
    });
    await logAudit(actor, 'CREATE_SUBSCRIBER', imsi, `Provisioned Open5GS subscriber IMSI=${imsi} APN=${row.apn}`);
  }

  return (await getSubscriber(imsi))!;
}

export async function deleteSubscriber(imsi: string, actor = 'admin'): Promise<boolean> {
  const existing = await getSubscriber(imsi);
  if (!existing) return false;
  const db = await ensureReady();
  await db.execute({ sql: 'DELETE FROM telebey_subscribers WHERE imsi = ?', args: [imsi] });
  await logAudit(actor, 'DELETE_SUBSCRIBER', imsi, `Deleted Open5GS subscriber IMSI=${imsi}`);
  return true;
}

// ─── Open5GS Profiles ───────────────────────────────────────────────────────

export async function listProfiles(): Promise<Open5gsProfile[]> {
  const db = await ensureReady();
  const res = await db.execute('SELECT * FROM telebey_profiles ORDER BY title ASC');
  return res.rows.map(rowToProfile);
}

export async function createProfile(input: Partial<Open5gsProfile>, actor = 'admin'): Promise<Open5gsProfile> {
  const db = await ensureReady();
  const title = String(input.title ?? '').trim();
  if (!title) throw new Error('Profile title is required.');
  const id = `prof-${randomBytes(4).toString('hex')}`;
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO telebey_profiles
      (id, title, apn, slice_sst, slice_sd, qos_index, arp_priority, ambr_dl_value, ambr_dl_unit, ambr_ul_value, ambr_ul_unit, subscriber_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      title,
      String(input.apn || 'internet').trim() || 'internet',
      Number(input.sliceSst ?? 1),
      String(input.sliceSd ?? '').trim(),
      Number(input.qosIndex ?? 9),
      Number(input.arpPriority ?? 8),
      Math.max(1, Number(input.ambrDlValue ?? 1)),
      Number(input.ambrDlUnit ?? 3),
      Math.max(1, Number(input.ambrUlValue ?? 1)),
      Number(input.ambrUlUnit ?? 3),
      Number(input.subscriberStatus ?? 0),
      now
    ]
  });
  await logAudit(actor, 'CREATE_PROFILE', id, `Created Open5GS profile ${title}`);
  const res = await db.execute({ sql: 'SELECT * FROM telebey_profiles WHERE id = ?', args: [id] });
  return rowToProfile(res.rows[0]);
}

export async function deleteProfile(id: string, actor = 'admin'): Promise<boolean> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'DELETE FROM telebey_profiles WHERE id = ?', args: [id] });
  if (res.rowsAffected > 0) {
    await logAudit(actor, 'DELETE_PROFILE', id, `Deleted Open5GS profile ${id}`);
    return true;
  }
  return false;
}

// ─── Orders & Billing ───────────────────────────────────────────────────────

/** Every order, or the ones of one member. */
export async function listOrders(of?: Owned): Promise<ApiOrder[]> {
  const db = await ensureReady();
  let sql = 'SELECT * FROM telebey_orders';
  const args: string[] = [];
  if (of) {
    sql += ` WHERE ${OWNED()}`;
    args.push(of.userId, of.userEmail, of.userEmail);
  }
  sql += ' ORDER BY created_at DESC';
  const res = await db.execute({ sql, args });
  if (of) await claim('telebey_orders', res.rows, of.userId);
  return res.rows.map(rowToOrder);
}

export async function listBusinessOrders(businessId: string): Promise<ApiOrder[]> {
  const res = await (await ensureReady()).execute({ sql: 'SELECT * FROM telebey_orders WHERE business_id = ? ORDER BY created_at DESC', args: [businessId] });
  return res.rows.map(rowToOrder);
}

export async function getOrder(id: string): Promise<ApiOrder | null> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_orders WHERE id = ?', args: [id] });
  return res.rows[0] ? rowToOrder(res.rows[0]) : null;
}

export async function createOrder(
  input: {
    userId?: string | null;
    userEmail: string;
    userName: string;
    items: ApiOrderItem[];
    currency?: string;
    status?: ApiOrder['status'];
    shipping?: Shipping | null;
    stockTaken?: boolean;
    requestKey?: string | null;
    businessId?: string | null;
  },
  actor = 'member'
): Promise<ApiOrder> {
  const db = await ensureReady();
  if (!Array.isArray(input.items) || input.items.length === 0) throw new Error('Order must contain at least one item.');
  if (!input.items.every((i) => i.productName && i.unitPrice >= 0 && Number.isInteger(i.quantity) && i.quantity > 0)) throw new Error('Every item needs a name, a price and how many.');
  const totalCents = input.items.reduce((sum, i) => sum + Math.max(0, Number(i.unitPrice)) * Math.max(1, Number(i.quantity)), 0);
  const id = `TB-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_orders (id, user_id, user_email, user_name, items_json, total_cents, currency, status, shipping_json, stock_taken, request_key, business_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, input.userId ?? null, input.userEmail, input.userName, JSON.stringify(input.items), totalCents, input.currency || 'USD', input.status ?? 'paid', input.shipping ? JSON.stringify(input.shipping) : null, input.stockTaken ? 1 : 0, input.requestKey || null, input.businessId || null, now]
  });

  await logAudit(actor, 'CREATE_ORDER', id, `Order ${id} for ${input.userEmail} ($${(totalCents / 100).toFixed(2)})`);
  const res = await db.execute({ sql: 'SELECT * FROM telebey_orders WHERE id = ?', args: [id] });
  return rowToOrder(res.rows[0]);
}

/** The order this cart already became. The answer can get lost on its way back to a phone. */
export async function orderWithKey(userId: string, key: string): Promise<ApiOrder | null> {
  const db = await ensureReady();
  const res = await db.execute({ sql: "SELECT * FROM telebey_orders WHERE user_id = ? AND request_key = ? AND status <> 'cancelled'", args: [userId, key] });
  return res.rows[0] ? rowToOrder(res.rows[0]) : null;
}

// ─── Audit & Summary Stats ──────────────────────────────────────────────────

export async function listAuditLogs(limit = 40): Promise<AuditEntry[]> {
  const db = await ensureReady();
  const safeLimit = Math.min(Math.max(1, limit), 200);
  const res = await db.execute({
    sql: 'SELECT * FROM telebey_audit_logs ORDER BY created_at DESC LIMIT ?',
    args: [safeLimit]
  });
  return res.rows.map((r) => ({
    id: String(r.id),
    actor: String(r.actor),
    action: String(r.action),
    target: String(r.target ?? ''),
    details: String(r.details ?? ''),
    createdAt: String(r.created_at)
  }));
}

export async function getPlatformStats() {
  const db = await ensureReady();
  const [plans, activePlans, sims, activeSims, subscribers, activeSubscribers, profiles, orders, revenue] = await Promise.all([
    db.execute('SELECT COUNT(*) AS c FROM telebey_plans'),
    db.execute('SELECT COUNT(*) AS c FROM telebey_plans WHERE is_active = 1'),
    db.execute('SELECT COUNT(*) AS c FROM telebey_sims'),
    db.execute("SELECT COUNT(*) AS c FROM telebey_sims WHERE status = 'active'"),
    db.execute('SELECT COUNT(*) AS c FROM telebey_subscribers'),
    db.execute('SELECT COUNT(*) AS c FROM telebey_subscribers WHERE subscriber_status = 0'),
    db.execute('SELECT COUNT(*) AS c FROM telebey_profiles'),
    db.execute('SELECT COUNT(*) AS c FROM telebey_orders'),
    db.execute("SELECT COALESCE(SUM(total_cents - refunded_cents), 0) AS s FROM telebey_orders WHERE status IN ('paid', 'fulfilled')")
  ]);

  return {
    plansTotal: Number(plans.rows[0]?.c ?? 0),
    plansActive: Number(activePlans.rows[0]?.c ?? 0),
    simsTotal: Number(sims.rows[0]?.c ?? 0),
    simsActive: Number(activeSims.rows[0]?.c ?? 0),
    subscribersTotal: Number(subscribers.rows[0]?.c ?? 0),
    subscribersGranted: Number(activeSubscribers.rows[0]?.c ?? 0),
    profilesTotal: Number(profiles.rows[0]?.c ?? 0),
    ordersTotal: Number(orders.rows[0]?.c ?? 0),
    revenueCents: Number(revenue.rows[0]?.s ?? 0)
  };
}
