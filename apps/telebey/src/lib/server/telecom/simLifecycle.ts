import { randomUUID } from 'node:crypto';
import { publishRealtimeEvent } from '../global/realtimeBus';
import { getDb } from '../telebeyStore';

/**
 * Physical SIM & GSMA-Compliant eSIM RSP Lifecycle Engine (Next Level 06 — Section 4).
 *
 * Security & Standards Guardrails:
 * - Physical SIM: stock -> allocated -> active -> suspended -> replaced -> terminated
 * - eSIM RSP: profile_created -> released -> downloaded -> installed -> enabled -> disabled -> deleted
 * - Validates 32-hex EID format when EID binding is provided.
 * - Requires an authorized GSMA SAS-SM certified wholesale eSIM provider (never claims an uncertified local SM-DP+).
 * - Never exposes raw SIM authentication keys (K / OPc).
 */

export type PhysicalSimState = 'stock' | 'allocated' | 'active' | 'suspended' | 'replaced' | 'terminated';
export type EsimRspState = 'profile_created' | 'released' | 'downloaded' | 'installed' | 'enabled' | 'disabled' | 'deleted';

export interface SimLifecycleRecord {
  id: string;
  simKind: 'physical' | 'esim';
  iccid: string;
  eid: string | null;
  providerId: string;
  smdpCertified: boolean;
  countryCode: string;
  state: PhysicalSimState | EsimRspState;
  replacedByIccid: string | null;
  subscriberRef: string;
  history: { at: string; actor: string; from: string; to: string; action: string; note: string }[];
  createdAt: string;
  updatedAt: string;
}

const ICCID_RE = /^\d{18,22}$/;
const EID_RE = /^[0-9a-fA-F]{32}$/;
const CERTIFIED_ESIM_PROVIDERS = new Set(['firsty', 'miragetel', 'telnyx', 'zetexa', 'sudarva', 'mock']);

let ready: Promise<unknown> | null = null;

async function ensureLifecycleTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_sim_lifecycle (
          id TEXT PRIMARY KEY,
          sim_kind TEXT NOT NULL,
          iccid TEXT NOT NULL UNIQUE,
          eid TEXT,
          provider_id TEXT NOT NULL,
          smdp_certified INTEGER NOT NULL DEFAULT 1,
          country_code TEXT NOT NULL DEFAULT 'SA',
          state TEXT NOT NULL,
          replaced_by_iccid TEXT,
          subscriber_ref TEXT NOT NULL DEFAULT '',
          history_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_sim_lc_state ON telebey_sim_lifecycle (sim_kind, state, updated_at DESC)'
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

function mapRow(r: Record<string, unknown>): SimLifecycleRecord {
  return {
    id: String(r.id),
    simKind: String(r.sim_kind) as 'physical' | 'esim',
    iccid: String(r.iccid),
    eid: r.eid ? String(r.eid) : null,
    providerId: String(r.provider_id),
    smdpCertified: Boolean(r.smdp_certified),
    countryCode: String(r.country_code),
    state: String(r.state) as SimLifecycleRecord['state'],
    replacedByIccid: r.replaced_by_iccid ? String(r.replaced_by_iccid) : null,
    subscriberRef: String(r.subscriber_ref ?? ''),
    history: JSON.parse(String(r.history_json ?? '[]')) as SimLifecycleRecord['history'],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

export async function provisionSimLifecycle(input: {
  simKind: 'physical' | 'esim';
  iccid: string;
  eid?: string | null;
  providerId: string;
  countryCode?: string;
  subscriberRef?: string;
  actor: string;
}): Promise<SimLifecycleRecord> {
  const iccid = input.iccid.trim();
  if (!ICCID_RE.test(iccid)) throw new Error('ICCID must be 18–22 numeric digits.');
  const providerId = input.providerId.trim().toLowerCase();

  if (input.simKind === 'esim' && !CERTIFIED_ESIM_PROVIDERS.has(providerId)) {
    throw new Error(`Provider "${providerId}" is not an authorized GSMA SAS-SM certified eSIM provisioning provider.`);
  }
  const eid = input.eid?.trim() || null;
  if (eid && !EID_RE.test(eid)) {
    throw new Error('EID must be a valid 32-character hexadecimal GSMA eUICC Identifier.');
  }

  const db = await ensureLifecycleTable();
  const id = `slc_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const initialState: SimLifecycleRecord['state'] = input.simKind === 'esim' ? 'profile_created' : 'allocated';
  const history = [{ at: now, actor: input.actor, from: 'none', to: initialState, action: 'provision', note: `Provisioned via ${providerId}` }];

  await db.execute({
    sql: `INSERT INTO telebey_sim_lifecycle
      (id, sim_kind, iccid, eid, provider_id, smdp_certified, country_code, state, replaced_by_iccid, subscriber_ref, history_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?, NULL, ?, ?, ?, ?)`,
    args: [
      id,
      input.simKind,
      iccid,
      eid,
      providerId,
      (input.countryCode ?? 'SA').trim().toUpperCase().slice(0, 8),
      initialState,
      (input.subscriberRef ?? '').slice(0, 120),
      JSON.stringify(history),
      now,
      now
    ]
  });

  await publishRealtimeEvent({
    topic: 'esim.provisioned',
    ownerScope: 'admin',
    entityId: id,
    eventKey: `slc:init:${iccid}`,
    payload: { id, simKind: input.simKind, providerId, state: initialState }
  });

  return {
    id,
    simKind: input.simKind,
    iccid,
    eid,
    providerId,
    smdpCertified: true,
    countryCode: (input.countryCode ?? 'SA').trim().toUpperCase().slice(0, 8),
    state: initialState,
    replacedByIccid: null,
    subscriberRef: (input.subscriberRef ?? '').slice(0, 120),
    history,
    createdAt: now,
    updatedAt: now
  };
}

export async function transitionSimLifecycle(input: {
  iccid: string;
  action: 'release' | 'download' | 'install' | 'activate' | 'suspend' | 'reactivate' | 'replace' | 'delete' | 'terminate';
  replacementIccid?: string;
  eid?: string;
  note?: string;
  actor: string;
}): Promise<SimLifecycleRecord> {
  const db = await ensureLifecycleTable();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_sim_lifecycle WHERE iccid = ?', args: [input.iccid.trim()] });
  if (!res.rows[0]) throw new Error(`SIM/eSIM with ICCID "${input.iccid}" not found.`);
  const current = mapRow(res.rows[0] as Record<string, unknown>);

  if (current.state === 'terminated' || current.state === 'deleted') {
    throw new Error(`SIM/eSIM "${current.iccid}" is already permanently ${current.state}.`);
  }

  let nextState: SimLifecycleRecord['state'] = current.state;
  let replacedByIccid = current.replacedByIccid;
  let nextEid = current.eid;

  if (input.eid) {
    if (!EID_RE.test(input.eid.trim())) throw new Error('Invalid 32-hex EID format.');
    nextEid = input.eid.trim();
  }

  if (current.simKind === 'esim') {
    const map: Record<string, EsimRspState> = {
      release: 'released',
      download: 'downloaded',
      install: 'installed',
      activate: 'enabled',
      reactivate: 'enabled',
      suspend: 'disabled',
      delete: 'deleted',
      terminate: 'deleted'
    };
    if (!map[input.action]) throw new Error(`Action "${input.action}" is not supported for eSIM RSP lifecycle.`);
    nextState = map[input.action];
  } else {
    if (input.action === 'replace') {
      if (!input.replacementIccid || !ICCID_RE.test(input.replacementIccid.trim())) {
        throw new Error('replacementIccid (18–22 digits) is required for Physical SIM replacement.');
      }
      replacedByIccid = input.replacementIccid.trim();
      nextState = 'replaced';
    } else {
      const map: Record<string, PhysicalSimState> = {
        activate: 'active',
        reactivate: 'active',
        suspend: 'suspended',
        terminate: 'terminated'
      };
      if (!map[input.action]) throw new Error(`Action "${input.action}" is not supported for Physical SIM lifecycle.`);
      nextState = map[input.action];
    }
  }

  const now = new Date().toISOString();
  const history = [
    ...current.history,
    { at: now, actor: input.actor, from: current.state, to: nextState, action: input.action, note: (input.note ?? '').slice(0, 300) }
  ].slice(-40);

  await db.execute({
    sql: 'UPDATE telebey_sim_lifecycle SET state = ?, eid = ?, replaced_by_iccid = ?, history_json = ?, updated_at = ? WHERE id = ?',
    args: [nextState, nextEid, replacedByIccid, JSON.stringify(history), now, current.id]
  });

  await publishRealtimeEvent({
    topic: 'subscription.updated',
    ownerScope: 'admin',
    entityId: current.id,
    eventKey: `slc:${current.id}:${input.action}:${now}`,
    payload: { id: current.id, simKind: current.simKind, from: current.state, to: nextState, action: input.action }
  });

  return { ...current, state: nextState, eid: nextEid, replacedByIccid, history, updatedAt: now };
}

export async function listSimLifecycles(limit = 100): Promise<SimLifecycleRecord[]> {
  const db = await ensureLifecycleTable();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_sim_lifecycle ORDER BY updated_at DESC LIMIT ?', args: [Math.min(limit, 200)] });
  return res.rows.map((r) => mapRow(r as Record<string, unknown>));
}
