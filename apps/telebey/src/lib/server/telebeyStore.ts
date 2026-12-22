import { createClient, type Client, type Row } from '@libsql/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { PLANS } from '$lib/data/telebey';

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
  createdAt: string;
  updatedAt: string;
}

export interface ApiSim {
  id: string;
  userId: string | null;
  userEmail: string;
  userName: string;
  iccid: string;
  imsi: string;
  msisdn: string;
  status: 'active' | 'blocked' | 'pending';
  dataUsedMb: number;
  planId: string | null;
  planName: string | null;
  planDataLimitMb: number | null;
  apn: string;
  createdAt: string;
  updatedAt: string;
}

export interface Open5gsSubscriber {
  imsi: string;
  msisdn: string;
  subscriberStatus: number; // 0 = Service Granted, 1 = Operator Determined Barring
  operatorDeterminedBarring: number;
  networkAccessMode: number;
  k: string;
  opc: string;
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
}

export interface ApiOrder {
  id: string;
  userId: string | null;
  userEmail: string;
  userName: string;
  items: ApiOrderItem[];
  totalCents: number;
  currency: string;
  status: 'paid' | 'processing' | 'fulfilled' | 'cancelled';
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

let client: Client | null = null;
let ready: Promise<void> | null = null;

function getDbUrl(): string {
  const envUrl = process.env.TELEBEY_DATABASE_URL?.trim();
  if (envUrl) return envUrl;
  const dbPath = resolve(process.cwd(), '.data', 'telebey.db');
  mkdirSync(dirname(dbPath), { recursive: true });
  return `file:${dbPath}`;
}

function getClient(): Client {
  if (!client) {
    client = createClient({
      url: getDbUrl(),
      authToken: process.env.TELEBEY_DATABASE_AUTH_TOKEN?.trim() || undefined
    });
  }
  return client;
}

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
  const db = getClient();
  if (!ready) {
    ready = initSchema(db).catch((err) => {
      ready = null;
      throw err;
    });
  }
  await ready;
  return db;
}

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
      )`
    ],
    'write'
  );

  await seedDefaults(db);
}

async function seedDefaults(db: Client): Promise<void> {
  const now = new Date().toISOString();

  const planCount = Number((await db.execute('SELECT COUNT(*) AS c FROM telebey_plans')).rows[0]?.c ?? 0);
  if (planCount === 0) {
    const limits: Record<string, number> = {
      'plan-starter': 5120,
      'plan-unlimited': -1,
      'plan-explorer': 20480
    };
    for (let i = 0; i < PLANS.length; i++) {
      const p = PLANS[i];
      await db.execute({
        sql: `INSERT OR IGNORE INTO telebey_plans
          (id, code, name, description, data_label, data_limit_mb, price_cents, validity_days, features_json, popular, is_active, sort_order, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 30, ?, ?, 1, ?, ?, ?)`,
        args: [
          p.id,
          p.code,
          p.name,
          p.description,
          p.data,
          limits[p.id] ?? 10240,
          Math.round(p.price * 100),
          JSON.stringify(p.features),
          p.popular ? 1 : 0,
          i + 1,
          now,
          now
        ]
      });
    }
  }

  const profileCount = Number((await db.execute('SELECT COUNT(*) AS c FROM telebey_profiles')).rows[0]?.c ?? 0);
  if (profileCount === 0) {
    const seedProfiles = [
      { id: 'prof-embb', title: '5G Standard eMBB', apn: 'internet', sst: 1, sd: '', qos: 9, arp: 8, dlV: 500, dlU: 2, ulV: 250, ulU: 2 },
      { id: 'prof-unlimited', title: '5G Unlimited Pro', apn: 'internet', sst: 1, sd: '000001', qos: 6, arp: 4, dlV: 1, dlU: 3, ulV: 1, ulU: 3 },
      { id: 'prof-fwa', title: 'HomeNet FWA 1Gbps', apn: 'fwa.telebey', sst: 1, sd: '000002', qos: 5, arp: 3, dlV: 2, dlU: 3, ulV: 1, ulU: 3 }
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

  const subCount = Number((await db.execute('SELECT COUNT(*) AS c FROM telebey_subscribers')).rows[0]?.c ?? 0);
  if (subCount === 0) {
    // Matches TelebeyISP/isp.router-dashboard/webui/server/seed-demo.js
    await db.execute({
      sql: `INSERT OR IGNORE INTO telebey_subscribers
        (imsi, msisdn, subscriber_status, operator_determined_barring, network_access_mode, k, opc, amf, ambr_dl_value, ambr_dl_unit, ambr_ul_value, ambr_ul_unit, slice_sst, slice_sd, apn, session_type, qos_index, arp_priority, profile_name, created_at, updated_at)
        VALUES (?, ?, 0, 0, 0, ?, ?, '8000', 1, 3, 1, 3, 1, '', 'internet', 3, 9, 8, '5G Unlimited Pro', ?, ?)`,
      args: [
        '001010000000001',
        '1234567890',
        '465B5CE8B199B49FAA5F0A2EE238A6BC',
        'E8ED289DEBA952E4283B54E88E6183CA',
        now,
        now
      ]
    });
  }

  const simCount = Number((await db.execute('SELECT COUNT(*) AS c FROM telebey_sims')).rows[0]?.c ?? 0);
  if (simCount === 0) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO telebey_sims
        (id, user_id, user_email, user_name, iccid, imsi, msisdn, status, data_used_mb, plan_id, apn, created_at, updated_at)
        VALUES (?, NULL, 'ops@telebey.com', 'Telebey Core Demo', ?, ?, ?, 'active', 1420, 'plan-unlimited', 'internet', ?, ?)`,
      args: ['sim-demo-1', '89010010100000000014', '001010000000001', '1234567890', now, now]
    });
    await db.execute({
      sql: `INSERT INTO telebey_audit_logs (id, actor, action, target, details, created_at)
        VALUES (?, 'system', 'INIT_PLATFORM', 'telebey-apigate', 'Seeded Telebey 5G plans, Open5GS profiles, and demo subscriber 001010000000001', ?)`,
      args: [randomUUID(), now]
    });
  }
}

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
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

function rowToSim(r: Row): ApiSim {
  return {
    id: String(r.id),
    userId: r.user_id ? String(r.user_id) : null,
    userEmail: String(r.user_email ?? ''),
    userName: String(r.user_name ?? ''),
    iccid: String(r.iccid),
    imsi: String(r.imsi),
    msisdn: String(r.msisdn ?? ''),
    status: (String(r.status) as ApiSim['status']) || 'active',
    dataUsedMb: Number(r.data_used_mb ?? 0),
    planId: r.plan_id ? String(r.plan_id) : null,
    planName: r.plan_name ? String(r.plan_name) : null,
    planDataLimitMb: r.plan_data_limit_mb !== null && r.plan_data_limit_mb !== undefined ? Number(r.plan_data_limit_mb) : null,
    apn: String(r.apn ?? 'internet'),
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
    k: String(r.k ?? ''),
    opc: String(r.opc ?? ''),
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
    status: (String(r.status) as ApiOrder['status']) || 'paid',
    createdAt: String(r.created_at)
  };
}

export async function logAudit(actor: string, action: string, target: string, details: string): Promise<void> {
  const db = await ensureReady();
  await db.execute({
    sql: 'INSERT INTO telebey_audit_logs (id, actor, action, target, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    args: [randomUUID(), actor, action, target, details, new Date().toISOString()]
  });
}

// ─── Plans ──────────────────────────────────────────────────────────────────

export async function listPlans(includeInactive = false): Promise<ApiPlan[]> {
  const db = await ensureReady();
  const sql = includeInactive
    ? 'SELECT * FROM telebey_plans ORDER BY sort_order ASC, price_cents ASC'
    : 'SELECT * FROM telebey_plans WHERE is_active = 1 ORDER BY sort_order ASC, price_cents ASC';
  const res = await db.execute(sql);
  return res.rows.map(rowToPlan);
}

export async function getPlan(id: string): Promise<ApiPlan | null> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_plans WHERE id = ? OR code = ?', args: [id, id] });
  return res.rows[0] ? rowToPlan(res.rows[0]) : null;
}

export async function createPlan(input: Partial<ApiPlan>, actor = 'admin'): Promise<ApiPlan> {
  const db = await ensureReady();
  const now = new Date().toISOString();
  const name = String(input.name ?? '').trim();
  if (!name) throw new Error('Plan name is required.');
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `plan_${Date.now()}`;
  const id = input.id?.trim() || `plan-${slug}-${randomBytes(2).toString('hex')}`;
  const code = input.code?.trim() || `${slug}_${randomBytes(2).toString('hex')}`;
  const dataLimitMb = Number.isFinite(Number(input.dataLimitMb)) ? Number(input.dataLimitMb) : 10240;
  const dataLabel =
    String(input.dataLabel ?? '').trim() ||
    (dataLimitMb < 0 ? 'Unlimited' : dataLimitMb >= 1024 ? `${Math.round(dataLimitMb / 1024)}GB` : `${dataLimitMb}MB`);
  const priceCents = Math.max(0, Math.round(Number(input.priceCents ?? 1500)));
  const validityDays = Math.max(1, Math.round(Number(input.validityDays ?? 30)));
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

  await logAudit(actor, 'CREATE_PLAN', id, `Created plan ${name} ($${(priceCents / 100).toFixed(2)} / ${dataLabel})`);
  return (await getPlan(id))!;
}

export async function updatePlan(id: string, input: Partial<ApiPlan>, actor = 'admin'): Promise<ApiPlan | null> {
  const existing = await getPlan(id);
  if (!existing) return null;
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
  const validityDays = input.validityDays !== undefined ? Math.max(1, Math.round(Number(input.validityDays))) : existing.validityDays;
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

  await logAudit(actor, 'UPDATE_PLAN', existing.id, `Updated plan ${name}`);
  return await getPlan(existing.id);
}

export async function deletePlan(id: string, actor = 'admin'): Promise<boolean> {
  const existing = await getPlan(id);
  if (!existing) return false;
  const db = await ensureReady();
  await db.execute({ sql: 'DELETE FROM telebey_plans WHERE id = ?', args: [existing.id] });
  await logAudit(actor, 'DELETE_PLAN', existing.id, `Removed plan ${existing.name}`);
  return true;
}

// ─── SIMs & eSIMs ───────────────────────────────────────────────────────────

export async function listSims(filter?: { userId?: string | null; userEmail?: string | null }): Promise<ApiSim[]> {
  const db = await ensureReady();
  let sql = `SELECT s.*, p.name AS plan_name, p.data_limit_mb AS plan_data_limit_mb
    FROM telebey_sims s
    LEFT JOIN telebey_plans p ON p.id = s.plan_id`;
  const args: string[] = [];
  if (filter?.userId || filter?.userEmail) {
    sql += " WHERE s.user_id = ? OR (s.user_email != '' AND lower(s.user_email) = lower(?))";
    args.push(filter.userId ?? '__none__', filter.userEmail ?? '__none__');
  }
  sql += ' ORDER BY s.created_at DESC';
  const res = await db.execute({ sql, args });
  return res.rows.map(rowToSim);
}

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

export async function activateSim(
  input: {
    iccid: string;
    imsi: string;
    msisdn?: string;
    planId?: string | null;
    apn?: string;
    userId?: string | null;
    userEmail?: string;
    userName?: string;
  },
  actor = 'member'
): Promise<{ sim: ApiSim; subscriber: Open5gsSubscriber }> {
  const db = await ensureReady();
  const now = new Date().toISOString();
  const iccid = input.iccid.replace(/\s+/g, '');
  const imsi = input.imsi.replace(/\s+/g, '');
  if (!/^\d{19,20}$/.test(iccid)) throw new Error('ICCID must be 19 or 20 digits.');
  if (!/^\d{15}$/.test(imsi)) throw new Error('IMSI must be exactly 15 digits.');

  const existing = await db.execute({
    sql: 'SELECT id FROM telebey_sims WHERE iccid = ? OR imsi = ?',
    args: [iccid, imsi]
  });
  if (existing.rows.length > 0) {
    throw new Error('This ICCID or IMSI is already registered on Telebey.');
  }

  const apn = (input.apn || 'internet').trim() || 'internet';
  const msisdn = (input.msisdn || '').replace(/\s+/g, '');
  const simId = `sim-${randomBytes(4).toString('hex')}`;
  const planId = input.planId || 'plan-starter';

  await db.execute({
    sql: `INSERT INTO telebey_sims
      (id, user_id, user_email, user_name, iccid, imsi, msisdn, status, data_used_mb, plan_id, apn, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 0, ?, ?, ?, ?)`,
    args: [
      simId,
      input.userId ?? null,
      input.userEmail ?? '',
      input.userName ?? '',
      iccid,
      imsi,
      msisdn,
      planId,
      apn,
      now,
      now
    ]
  });

  // Auto-provision into Open5GS Router Dashboard subscriber store
  let subscriber = await getSubscriber(imsi);
  if (!subscriber) {
    subscriber = await upsertSubscriber(
      {
        imsi,
        msisdn,
        apn,
        subscriberStatus: 0,
        profileName: '5G Standard eMBB'
      },
      actor
    );
  }

  await logAudit(actor, 'ACTIVATE_SIM', simId, `Activated eSIM ICCID=${iccid} IMSI=${imsi} and provisioned Open5GS subscriber`);
  return { sim: (await getSim(simId))!, subscriber };
}

export async function updateSim(
  id: string,
  input: { status?: 'active' | 'blocked' | 'pending'; planId?: string | null; dataUsedMb?: number; msisdn?: string; apn?: string },
  actor = 'admin'
): Promise<ApiSim | null> {
  const existing = await getSim(id);
  if (!existing) return null;
  const db = await ensureReady();
  const now = new Date().toISOString();

  const status = input.status ?? existing.status;
  const planId = input.planId !== undefined ? input.planId : existing.planId;
  const dataUsedMb = input.dataUsedMb !== undefined ? Math.max(0, Math.round(Number(input.dataUsedMb))) : existing.dataUsedMb;
  const msisdn = input.msisdn !== undefined ? input.msisdn.trim() : existing.msisdn;
  const apn = input.apn !== undefined ? input.apn.trim() || 'internet' : existing.apn;

  await db.execute({
    sql: 'UPDATE telebey_sims SET status = ?, plan_id = ?, data_used_mb = ?, msisdn = ?, apn = ?, updated_at = ? WHERE id = ?',
    args: [status, planId, dataUsedMb, msisdn, apn, now, existing.id]
  });

  // Mirror block/unblock directly to Open5GS subscriber_status (0 = granted, 1 = barred)
  if (input.status && input.status !== existing.status) {
    const subStatus = status === 'blocked' ? 1 : 0;
    await db.execute({
      sql: 'UPDATE telebey_subscribers SET subscriber_status = ?, updated_at = ? WHERE imsi = ?',
      args: [subStatus, now, existing.imsi]
    });
  }

  await logAudit(actor, 'UPDATE_SIM', existing.id, `Updated SIM ${existing.iccid} status=${status} plan=${planId ?? 'none'}`);
  return await getSim(existing.id);
}

export async function deleteSim(id: string, actor = 'admin'): Promise<boolean> {
  const existing = await getSim(id);
  if (!existing) return false;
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

export async function upsertSubscriber(input: Partial<Open5gsSubscriber> & { imsi: string }, actor = 'admin'): Promise<Open5gsSubscriber> {
  const db = await ensureReady();
  const now = new Date().toISOString();
  const imsi = String(input.imsi || '').replace(/\s+/g, '');
  if (!/^\d{14,15}$/.test(imsi)) throw new Error('IMSI must be 14–15 digits.');

  const existing = await getSubscriber(imsi);
  const k = (input.k || existing?.k || randomHex16()).toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 32) || randomHex16();
  const opc = (input.opc || existing?.opc || randomHex16()).toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 32) || randomHex16();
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
        k = ?, opc = ?, amf = ?, ambr_dl_value = ?, ambr_dl_unit = ?, ambr_ul_value = ?, ambr_ul_unit = ?,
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
      sql: 'UPDATE telebey_sims SET status = ?, updated_at = ? WHERE imsi = ?',
      args: [row.subscriberStatus === 0 ? 'active' : 'blocked', now, imsi]
    });
    await logAudit(actor, 'UPDATE_SUBSCRIBER', imsi, `Updated Open5GS subscriber IMSI=${imsi} APN=${row.apn} SST=${row.sliceSst} 5QI=${row.qosIndex}`);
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

export async function listOrders(filter?: { userId?: string | null; userEmail?: string | null }): Promise<ApiOrder[]> {
  const db = await ensureReady();
  let sql = 'SELECT * FROM telebey_orders';
  const args: string[] = [];
  if (filter?.userId || filter?.userEmail) {
    sql += " WHERE user_id = ? OR (user_email != '' AND lower(user_email) = lower(?))";
    args.push(filter.userId ?? '__none__', filter.userEmail ?? '__none__');
  }
  sql += ' ORDER BY created_at DESC';
  const res = await db.execute({ sql, args });
  return res.rows.map(rowToOrder);
}

export async function createOrder(
  input: {
    userId?: string | null;
    userEmail: string;
    userName: string;
    items: ApiOrderItem[];
    currency?: string;
  },
  actor = 'member'
): Promise<ApiOrder> {
  const db = await ensureReady();
  if (!Array.isArray(input.items) || input.items.length === 0) throw new Error('Order must contain at least one item.');
  const totalCents = input.items.reduce((sum, i) => sum + Math.max(0, Number(i.unitPrice)) * Math.max(1, Number(i.quantity)), 0);
  const id = `TB-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_orders (id, user_id, user_email, user_name, items_json, total_cents, currency, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', ?)`,
    args: [id, input.userId ?? null, input.userEmail, input.userName, JSON.stringify(input.items), totalCents, input.currency || 'USD', now]
  });

  await logAudit(actor, 'CREATE_ORDER', id, `Order ${id} for ${input.userEmail} ($${(totalCents / 100).toFixed(2)})`);
  const res = await db.execute({ sql: 'SELECT * FROM telebey_orders WHERE id = ?', args: [id] });
  return rowToOrder(res.rows[0]);
}

export async function updateOrderStatus(id: string, status: ApiOrder['status'], actor = 'admin'): Promise<ApiOrder | null> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'UPDATE telebey_orders SET status = ? WHERE id = ?', args: [status, id] });
  if (res.rowsAffected === 0) return null;
  await logAudit(actor, 'UPDATE_ORDER', id, `Order ${id} marked ${status}`);
  const row = await db.execute({ sql: 'SELECT * FROM telebey_orders WHERE id = ?', args: [id] });
  return row.rows[0] ? rowToOrder(row.rows[0]) : null;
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
    db.execute("SELECT COALESCE(SUM(total_cents), 0) AS s FROM telebey_orders WHERE status != 'cancelled'")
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
