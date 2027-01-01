import { randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';

/**
 * Multi-Tenant B2B Organization, Team & 4-Tier Reseller Hierarchy Engine (Next Level 05 — Sections 4 & 5).
 *
 * Hierarchy levels:
 *   Telebey (root)
 *     └── master_distributor
 *          └── regional_distributor
 *               └── reseller
 *                    └── business_customer (end B2B account)
 *
 * Preserves existing `telebey_partners` and `telebey_sims` without duplicating customer/subscription tables.
 * Enforces strict multi-tenant isolation, acyclic hierarchy validation, and auditable financial ledgers.
 */

export type ResellerLevel = 'master_distributor' | 'regional_distributor' | 'reseller' | 'business_customer';
export type OrgVerificationStatus = 'pending' | 'verified' | 'rejected' | 'suspended';
export type OrgTeamRole = 'org_owner' | 'org_admin' | 'developer' | 'finance' | 'viewer';

const LEVEL_RANK: Record<ResellerLevel, number> = {
  master_distributor: 1,
  regional_distributor: 2,
  reseller: 3,
  business_customer: 4
};

export interface B2bOrganization {
  id: string;
  name: string;
  registrationNumber: string;
  vatId: string;
  countryCode: string;
  contactEmail: string;
  level: ResellerLevel;
  parentOrgId: string | null;
  partnerId: string | null;
  verificationStatus: OrgVerificationStatus;
  commissionRatePct: number;
  customMarkupPct: number;
  currency: 'SAR' | 'AED' | 'EUR' | 'USD';
  balanceMinor: number;
  creditLimitMinor: number;
  createdAt: string;
  updatedAt: string;
}

export interface B2bOrgMember {
  id: string;
  orgId: string;
  email: string;
  displayName: string;
  role: OrgTeamRole;
  status: 'active' | 'disabled';
  createdAt: string;
}

export interface B2bLedgerEntry {
  id: string;
  orgId: string;
  kind: 'credit_topup' | 'order_debit' | 'commission_earned' | 'refund_credit';
  amountMinor: number;
  currency: string;
  balanceAfterMinor: number;
  referenceId: string;
  note: string;
  actor: string;
  createdAt: string;
}

let ready: Promise<unknown> | null = null;

async function ensureB2bTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_b2b_orgs (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          registration_number TEXT NOT NULL DEFAULT '',
          vat_id TEXT NOT NULL DEFAULT '',
          country_code TEXT NOT NULL DEFAULT 'SA',
          contact_email TEXT NOT NULL,
          level TEXT NOT NULL DEFAULT 'reseller',
          parent_org_id TEXT,
          partner_id TEXT,
          verification_status TEXT NOT NULL DEFAULT 'pending',
          commission_rate_pct REAL NOT NULL DEFAULT 5,
          custom_markup_pct REAL NOT NULL DEFAULT 15,
          currency TEXT NOT NULL DEFAULT 'SAR',
          balance_minor INTEGER NOT NULL DEFAULT 0,
          credit_limit_minor INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_b2b_members (
          id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          email TEXT NOT NULL,
          display_name TEXT NOT NULL DEFAULT '',
          role TEXT NOT NULL DEFAULT 'viewer',
          status TEXT NOT NULL DEFAULT 'active',
          created_at TEXT NOT NULL,
          UNIQUE (org_id, email)
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_b2b_ledger (
          id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          kind TEXT NOT NULL,
          amount_minor INTEGER NOT NULL,
          currency TEXT NOT NULL,
          balance_after_minor INTEGER NOT NULL,
          reference_id TEXT NOT NULL DEFAULT '',
          note TEXT NOT NULL DEFAULT '',
          actor TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_b2b_orgs_parent ON telebey_b2b_orgs (parent_org_id)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_b2b_orgs_partner ON telebey_b2b_orgs (partner_id)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_b2b_ledger_org ON telebey_b2b_ledger (org_id, created_at DESC)'
      ],
      'write'
    )
    .catch((err) => {
      ready = null;
      throw err;
    });
  await ready;
  return db;
}

function mapOrg(r: Record<string, unknown>): B2bOrganization {
  return {
    id: String(r.id),
    name: String(r.name),
    registrationNumber: String(r.registration_number ?? ''),
    vatId: String(r.vat_id ?? ''),
    countryCode: String(r.country_code ?? 'SA'),
    contactEmail: String(r.contact_email),
    level: String(r.level) as ResellerLevel,
    parentOrgId: r.parent_org_id ? String(r.parent_org_id) : null,
    partnerId: r.partner_id ? String(r.partner_id) : null,
    verificationStatus: String(r.verification_status) as OrgVerificationStatus,
    commissionRatePct: Number(r.commission_rate_pct),
    customMarkupPct: Number(r.custom_markup_pct),
    currency: String(r.currency) as B2bOrganization['currency'],
    balanceMinor: Number(r.balance_minor),
    creditLimitMinor: Number(r.credit_limit_minor),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

export async function getB2bOrg(id: string): Promise<B2bOrganization | null> {
  const db = await ensureB2bTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_b2b_orgs WHERE id = ?', args: [id] });
  return res.rows[0] ? mapOrg(res.rows[0] as Record<string, unknown>) : null;
}

export async function getB2bOrgByPartnerId(partnerId: string): Promise<B2bOrganization | null> {
  const db = await ensureB2bTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_b2b_orgs WHERE partner_id = ? LIMIT 1', args: [partnerId] });
  return res.rows[0] ? mapOrg(res.rows[0] as Record<string, unknown>) : null;
}

export async function listB2bOrgs(parentOrgId?: string | null): Promise<B2bOrganization[]> {
  const db = await ensureB2bTables();
  const res = parentOrgId
    ? await db.execute({ sql: 'SELECT * FROM telebey_b2b_orgs WHERE parent_org_id = ? ORDER BY created_at DESC LIMIT 200', args: [parentOrgId] })
    : await db.execute('SELECT * FROM telebey_b2b_orgs ORDER BY created_at DESC LIMIT 200');
  return res.rows.map((r) => mapOrg(r as Record<string, unknown>));
}

export async function registerB2bOrg(input: {
  name: string;
  contactEmail: string;
  registrationNumber?: string;
  vatId?: string;
  countryCode?: string;
  level?: ResellerLevel;
  parentOrgId?: string | null;
  partnerId?: string | null;
  commissionRatePct?: number;
  customMarkupPct?: number;
  currency?: B2bOrganization['currency'];
  creditLimitMinor?: number;
  autoVerify?: boolean;
}): Promise<B2bOrganization> {
  const db = await ensureB2bTables();
  const level: ResellerLevel = input.level ?? 'reseller';
  const parentOrgId = input.parentOrgId?.trim() || null;

  if (parentOrgId) {
    const parent = await getB2bOrg(parentOrgId);
    if (!parent) throw new Error(`Parent organization "${parentOrgId}" does not exist.`);
    if (LEVEL_RANK[parent.level] >= LEVEL_RANK[level]) {
      throw new Error(`Invalid hierarchy: "${parent.level}" cannot be parent of "${level}".`);
    }
  }

  const id = `org_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const verificationStatus: OrgVerificationStatus = input.autoVerify ? 'verified' : 'pending';
  const commissionRatePct = Math.min(Math.max(input.commissionRatePct ?? 5, 0), 30);
  const customMarkupPct = Math.min(Math.max(input.customMarkupPct ?? 15, 0), 100);
  const currency = input.currency ?? 'SAR';
  const creditLimitMinor = Math.max(0, Math.floor(input.creditLimitMinor ?? 0));

  await db.execute({
    sql: `INSERT INTO telebey_b2b_orgs
      (id, name, registration_number, vat_id, country_code, contact_email, level, parent_org_id, partner_id, verification_status, commission_rate_pct, custom_markup_pct, currency, balance_minor, credit_limit_minor, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    args: [
      id,
      input.name.trim().slice(0, 160),
      (input.registrationNumber ?? '').trim().slice(0, 80),
      (input.vatId ?? '').trim().slice(0, 80),
      (input.countryCode ?? 'SA').trim().toUpperCase().slice(0, 8),
      input.contactEmail.trim().slice(0, 254),
      level,
      parentOrgId,
      input.partnerId?.trim() || null,
      verificationStatus,
      commissionRatePct,
      customMarkupPct,
      currency,
      creditLimitMinor,
      now,
      now
    ]
  });

  // Seed initial org_owner team member
  await addB2bMember({
    orgId: id,
    email: input.contactEmail,
    displayName: `${input.name} Owner`,
    role: 'org_owner'
  });

  return (await getB2bOrg(id))!;
}

export async function setB2bVerificationStatus(orgId: string, status: OrgVerificationStatus): Promise<B2bOrganization | null> {
  const db = await ensureB2bTables();
  await db.execute({
    sql: 'UPDATE telebey_b2b_orgs SET verification_status = ?, updated_at = ? WHERE id = ?',
    args: [status, new Date().toISOString(), orgId]
  });
  return getB2bOrg(orgId);
}

export async function addB2bMember(input: {
  orgId: string;
  email: string;
  displayName?: string;
  role: OrgTeamRole;
}): Promise<B2bOrgMember> {
  const db = await ensureB2bTables();
  const id = `mem_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const email = input.email.trim().toLowerCase().slice(0, 254);
  const displayName = (input.displayName ?? email.split('@')[0]).trim().slice(0, 120);

  await db.execute({
    sql: `INSERT INTO telebey_b2b_members (id, org_id, email, display_name, role, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'active', ?)
      ON CONFLICT(org_id, email) DO UPDATE SET role = excluded.role, display_name = excluded.display_name, status = 'active'`,
    args: [id, input.orgId, email, displayName, input.role, now]
  });

  return { id, orgId: input.orgId, email, displayName, role: input.role, status: 'active', createdAt: now };
}

export async function listB2bMembers(orgId: string): Promise<B2bOrgMember[]> {
  const db = await ensureB2bTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_b2b_members WHERE org_id = ? ORDER BY created_at ASC', args: [orgId] });
  return res.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    email: String(r.email),
    displayName: String(r.display_name ?? ''),
    role: String(r.role) as OrgTeamRole,
    status: String(r.status) as 'active' | 'disabled',
    createdAt: String(r.created_at)
  }));
}

/** Auditable financial balance & commission ledger entry with credit-limit guardrail. */
export async function recordB2bLedgerEntry(input: {
  orgId: string;
  kind: B2bLedgerEntry['kind'];
  amountMinor: number; // positive magnitude
  referenceId?: string;
  note?: string;
  actor: string;
}): Promise<B2bLedgerEntry> {
  const db = await ensureB2bTables();
  const org = await getB2bOrg(input.orgId);
  if (!org) throw new Error(`Organization "${input.orgId}" not found.`);
  const magnitude = Math.abs(Math.floor(input.amountMinor));
  if (magnitude <= 0) throw new Error('Ledger amountMinor must be positive.');

  const signedDelta = input.kind === 'order_debit' ? -magnitude : magnitude;
  const nextBalance = org.balanceMinor + signedDelta;
  if (input.kind === 'order_debit' && nextBalance < -org.creditLimitMinor) {
    throw new Error(`Insufficient balance/credit limit for organization "${org.name}".`);
  }

  const id = `led_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  await db.batch(
    [
      {
        sql: 'UPDATE telebey_b2b_orgs SET balance_minor = ?, updated_at = ? WHERE id = ?',
        args: [nextBalance, now, org.id]
      },
      {
        sql: `INSERT INTO telebey_b2b_ledger
          (id, org_id, kind, amount_minor, currency, balance_after_minor, reference_id, note, actor, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          org.id,
          input.kind,
          signedDelta,
          org.currency,
          nextBalance,
          (input.referenceId ?? '').slice(0, 120),
          (input.note ?? '').slice(0, 400),
          input.actor,
          now
        ]
      }
    ],
    'write'
  );

  return {
    id,
    orgId: org.id,
    kind: input.kind,
    amountMinor: signedDelta,
    currency: org.currency,
    balanceAfterMinor: nextBalance,
    referenceId: (input.referenceId ?? '').slice(0, 120),
    note: (input.note ?? '').slice(0, 400),
    actor: input.actor,
    createdAt: now
  };
}

export async function listB2bLedger(orgId: string, limit = 50): Promise<B2bLedgerEntry[]> {
  const db = await ensureB2bTables();
  const res = await db.execute({
    sql: 'SELECT * FROM telebey_b2b_ledger WHERE org_id = ? ORDER BY created_at DESC LIMIT ?',
    args: [orgId, Math.min(limit, 200)]
  });
  return res.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    kind: String(r.kind) as B2bLedgerEntry['kind'],
    amountMinor: Number(r.amount_minor),
    currency: String(r.currency),
    balanceAfterMinor: Number(r.balance_after_minor),
    referenceId: String(r.reference_id ?? ''),
    note: String(r.note ?? ''),
    actor: String(r.actor),
    createdAt: String(r.created_at)
  }));
}

/** Walks up the reseller hierarchy from leaf to root to compute multi-level commissions safely. */
export async function calculateHierarchyCommissions(leafOrgId: string, orderTotalMinor: number) {
  const chain: { orgId: string; name: string; level: ResellerLevel; commissionRatePct: number; commissionMinor: number }[] = [];
  const visited = new Set<string>();
  let current = await getB2bOrg(leafOrgId);
  let totalCommissionMinor = 0;

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    const commissionMinor = Math.round(orderTotalMinor * (current.commissionRatePct / 100));
    totalCommissionMinor += commissionMinor;
    chain.push({
      orgId: current.id,
      name: current.name,
      level: current.level,
      commissionRatePct: current.commissionRatePct,
      commissionMinor
    });
    current = current.parentOrgId ? await getB2bOrg(current.parentOrgId) : null;
  }

  return {
    leafOrgId,
    orderTotalMinor,
    totalCommissionMinor,
    netToTelebeyMinor: Math.max(0, orderTotalMinor - totalCommissionMinor),
    hierarchyChain: chain
  };
}
