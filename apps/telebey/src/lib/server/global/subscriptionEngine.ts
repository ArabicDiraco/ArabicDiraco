import { randomUUID } from 'node:crypto';
import { getDb, listPlans, listSims, type ApiSim } from '../telebeyStore';
import { publishRealtimeEvent } from './realtimeBus';

/**
 * Enhanced Global Subscription Engine (Next Level 04 — Section 6).
 * Preserves existing `telebey_sims` records and `simFlow.ts` rules while adding:
 * - Multi-model subscription classification (prepaid, postpaid, recurring, one_time_data, business, travel)
 * - Auditable subscription lifecycle transitions & history (`telebey_subscription_events`)
 * - Real-time event emission on every status or plan change
 */

export type SubscriptionModel = 'prepaid' | 'postpaid' | 'recurring' | 'one_time_data' | 'business' | 'travel';
export type SubscriptionAction = 'activate' | 'renew' | 'suspend' | 'reactivate' | 'cancel' | 'change_plan';

export interface SubscriptionLifecycleEvent {
  id: string;
  subscriptionId: string;
  ownerId: string;
  action: SubscriptionAction | 'created';
  fromStatus: string;
  toStatus: string;
  planId: string | null;
  model: SubscriptionModel;
  note: string;
  actor: string;
  createdAt: string;
}

let ready: Promise<unknown> | null = null;

async function ensureSubscriptionTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_subscription_meta (
          subscription_id TEXT PRIMARY KEY,
          model TEXT NOT NULL DEFAULT 'prepaid',
          auto_renew INTEGER NOT NULL DEFAULT 0,
          lifecycle_state TEXT NOT NULL DEFAULT 'active',
          canceled_at TEXT,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_subscription_events (
          id TEXT PRIMARY KEY,
          subscription_id TEXT NOT NULL,
          owner_id TEXT NOT NULL,
          action TEXT NOT NULL,
          from_status TEXT NOT NULL,
          to_status TEXT NOT NULL,
          plan_id TEXT,
          model TEXT NOT NULL DEFAULT 'prepaid',
          note TEXT NOT NULL DEFAULT '',
          actor TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_sub_events_sub ON telebey_subscription_events (subscription_id, created_at DESC)'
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

export function inferSubscriptionModel(sim: Pick<ApiSim, 'businessId' | 'planName'>): SubscriptionModel {
  if (sim.businessId) return 'business';
  if (/travel|roam|gcc|europe|global/i.test(sim.planName ?? '')) return 'travel';
  return 'prepaid';
}

export async function getSubscriptionHistory(subscriptionId: string): Promise<SubscriptionLifecycleEvent[]> {
  const db = await ensureSubscriptionTables();
  const res = await db.execute({
    sql: 'SELECT * FROM telebey_subscription_events WHERE subscription_id = ? ORDER BY created_at DESC LIMIT 50',
    args: [subscriptionId]
  });
  return res.rows.map((r) => ({
    id: String(r.id),
    subscriptionId: String(r.subscription_id),
    ownerId: String(r.owner_id),
    action: String(r.action) as SubscriptionLifecycleEvent['action'],
    fromStatus: String(r.from_status),
    toStatus: String(r.to_status),
    planId: r.plan_id ? String(r.plan_id) : null,
    model: String(r.model) as SubscriptionModel,
    note: String(r.note ?? ''),
    actor: String(r.actor),
    createdAt: String(r.created_at)
  }));
}

export async function getSubscriptionMetaMap(ids: string[]) {
  const db = await ensureSubscriptionTables();
  const map = new Map<string, { model: SubscriptionModel; autoRenew: boolean; lifecycleState: string; canceledAt: string | null }>();
  if (ids.length === 0) return map;
  const res = await db.execute('SELECT * FROM telebey_subscription_meta');
  for (const r of res.rows) {
    const id = String(r.subscription_id);
    if (!ids.includes(id)) continue;
    map.set(id, {
      model: String(r.model) as SubscriptionModel,
      autoRenew: Boolean(r.auto_renew),
      lifecycleState: String(r.lifecycle_state),
      canceledAt: r.canceled_at ? String(r.canceled_at) : null
    });
  }
  return map;
}

/**
 * Executes a validated subscription lifecycle transition and records an auditable history entry
 * + real-time event without destroying underlying SIM or billing records.
 */
export async function applySubscriptionTransition(input: {
  subscriptionId: string;
  ownerId: string;
  ownerEmail?: string;
  isAdmin?: boolean;
  action: SubscriptionAction;
  model?: SubscriptionModel;
  autoRenew?: boolean;
  newPlanId?: string;
  note?: string;
  actor: string;
}) {
  const db = await ensureSubscriptionTables();
  const sims = await listSims();
  const sim = sims.find(
    (s) =>
      s.id === input.subscriptionId &&
      (input.isAdmin || s.userId === input.ownerId || (input.ownerEmail && s.userEmail.toLowerCase() === input.ownerEmail.toLowerCase()))
  );

  const metaExisting = (await getSubscriptionMetaMap([input.subscriptionId])).get(input.subscriptionId);
  const currentStatus = metaExisting?.lifecycleState ?? sim?.status ?? 'pending';
  const model: SubscriptionModel = input.model ?? metaExisting?.model ?? (sim ? inferSubscriptionModel(sim) : 'prepaid');

  // If subscription does not exist in telebey_sims and caller is not admin, reject cleanly
  if (!sim && !input.isAdmin) {
    throw new Error('Subscription not found for this account.');
  }

  let nextStatus = currentStatus;
  let planId = sim?.planId ?? null;
  let autoRenew = input.autoRenew ?? metaExisting?.autoRenew ?? (model === 'recurring' || model === 'postpaid');
  let canceledAt = metaExisting?.canceledAt ?? null;
  const now = new Date().toISOString();

  switch (input.action) {
    case 'activate':
      nextStatus = 'active';
      break;
    case 'renew':
      if (currentStatus === 'canceled') throw new Error('Cannot renew a canceled subscription; create a new subscription instead.');
      nextStatus = 'active';
      break;
    case 'suspend':
      if (currentStatus === 'canceled') throw new Error('Cannot suspend a canceled subscription.');
      nextStatus = 'suspended';
      autoRenew = false;
      break;
    case 'reactivate':
      if (currentStatus === 'canceled') throw new Error('Cannot reactivate a permanently canceled subscription.');
      nextStatus = 'active';
      break;
    case 'cancel':
      nextStatus = 'canceled';
      autoRenew = false;
      canceledAt = now;
      break;
    case 'change_plan': {
      if (!input.newPlanId) throw new Error('newPlanId is required for change_plan.');
      const plans = await listPlans();
      const found = plans.find((p) => p.id === input.newPlanId && p.isActive);
      if (!found) throw new Error(`Target plan "${input.newPlanId}" is not active or does not exist.`);
      planId = found.id;
      break;
    }
  }

  await db.execute({
    sql: `INSERT INTO telebey_subscription_meta (subscription_id, model, auto_renew, lifecycle_state, canceled_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(subscription_id) DO UPDATE SET
        model = excluded.model,
        auto_renew = excluded.auto_renew,
        lifecycle_state = excluded.lifecycle_state,
        canceled_at = excluded.canceled_at,
        updated_at = excluded.updated_at`,
    args: [input.subscriptionId, model, autoRenew ? 1 : 0, nextStatus, canceledAt, now]
  });

  const evId = `subev_${randomUUID().slice(0, 10)}`;
  const event: SubscriptionLifecycleEvent = {
    id: evId,
    subscriptionId: input.subscriptionId,
    ownerId: sim?.userId ?? input.ownerId,
    action: input.action,
    fromStatus: currentStatus,
    toStatus: nextStatus,
    planId,
    model,
    note: (input.note ?? `Transition ${input.action}: ${currentStatus} -> ${nextStatus}`).slice(0, 500),
    actor: input.actor,
    createdAt: now
  };

  await db.execute({
    sql: `INSERT INTO telebey_subscription_events
      (id, subscription_id, owner_id, action, from_status, to_status, plan_id, model, note, actor, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      event.id,
      event.subscriptionId,
      event.ownerId,
      event.action,
      event.fromStatus,
      event.toStatus,
      event.planId,
      event.model,
      event.note,
      event.actor,
      event.createdAt
    ]
  });

  await publishRealtimeEvent({
    topic: 'subscription.updated',
    ownerScope: event.ownerId,
    entityId: event.subscriptionId,
    eventKey: `sub:${event.subscriptionId}:${evId}`,
    payload: {
      subscriptionId: event.subscriptionId,
      action: event.action,
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      planId: event.planId,
      model: event.model,
      autoRenew
    }
  });

  return {
    subscriptionId: input.subscriptionId,
    model,
    autoRenew,
    lifecycleState: nextStatus,
    planId,
    canceledAt,
    event
  };
}
