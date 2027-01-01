import { randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';

/**
 * Customer Notification Preferences & Deduplicated Dispatch (Next Level 11 — Section 9).
 *
 * Guarantees:
 * - Covers all 9 notification categories (activation, provisioning, payment, renewal, usage,
 *   low balance, expiration, provider incidents, security alerts).
 * - Deduplicates via `UNIQUE (user_id, dedup_key)` so customers never receive duplicate alerts.
 * - `security_alerts` and `payment_confirmation` are mandatory and cannot be disabled.
 */

export type CustomerNotificationCategory =
  | 'subscription_activation'
  | 'esim_provisioning'
  | 'payment_confirmation'
  | 'renewal_reminders'
  | 'usage_alerts'
  | 'low_data_balance'
  | 'subscription_expiration'
  | 'provider_incidents'
  | 'security_alerts';

export interface CustomerNotificationPreferences {
  userId: string;
  channels: {
    push: boolean;
    email: boolean;
    inApp: boolean;
  };
  categories: Record<CustomerNotificationCategory, boolean>;
  mandatoryCategories: CustomerNotificationCategory[];
  updatedAt: string;
}

export interface CustomerNotificationItem {
  id: string;
  userId: string;
  category: CustomerNotificationCategory;
  dedupKey: string;
  title: string;
  message: string;
  channelsDispatched: string[];
  readAt: string | null;
  createdAt: string;
}

const MANDATORY_CATEGORIES: CustomerNotificationCategory[] = ['security_alerts', 'payment_confirmation'];

const DEFAULT_CATEGORIES: Record<CustomerNotificationCategory, boolean> = {
  subscription_activation: true,
  esim_provisioning: true,
  payment_confirmation: true,
  renewal_reminders: true,
  usage_alerts: true,
  low_data_balance: true,
  subscription_expiration: true,
  provider_incidents: true,
  security_alerts: true
};

let ready: Promise<unknown> | null = null;

async function ensureNotifTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_customer_notification_prefs (
          user_id TEXT PRIMARY KEY,
          push_enabled INTEGER NOT NULL DEFAULT 1,
          email_enabled INTEGER NOT NULL DEFAULT 1,
          in_app_enabled INTEGER NOT NULL DEFAULT 1,
          categories_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_customer_notifications_log (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          category TEXT NOT NULL,
          dedup_key TEXT NOT NULL,
          title TEXT NOT NULL,
          message TEXT NOT NULL,
          channels_json TEXT NOT NULL,
          read_at TEXT,
          created_at TEXT NOT NULL,
          UNIQUE (user_id, dedup_key)
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_cust_notifs_user ON telebey_customer_notifications_log (user_id, created_at DESC)'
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

export async function getCustomerNotificationPreferences(userId: string): Promise<CustomerNotificationPreferences> {
  const db = await ensureNotifTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_customer_notification_prefs WHERE user_id = ?', args: [userId] });
  if (!res.rows[0]) {
    return {
      userId,
      channels: { push: true, email: true, inApp: true },
      categories: { ...DEFAULT_CATEGORIES },
      mandatoryCategories: MANDATORY_CATEGORIES,
      updatedAt: new Date().toISOString()
    };
  }
  const r = res.rows[0];
  const parsed = { ...DEFAULT_CATEGORIES, ...(JSON.parse(String(r.categories_json ?? '{}')) as Partial<Record<CustomerNotificationCategory, boolean>>) };
  for (const m of MANDATORY_CATEGORIES) parsed[m] = true;

  return {
    userId,
    channels: {
      push: Boolean(r.push_enabled),
      email: Boolean(r.email_enabled),
      inApp: Boolean(r.in_app_enabled)
    },
    categories: parsed,
    mandatoryCategories: MANDATORY_CATEGORIES,
    updatedAt: String(r.updated_at)
  };
}

export async function updateCustomerNotificationPreferences(
  userId: string,
  patch: {
    channels?: Partial<{ push: boolean; email: boolean; inApp: boolean }>;
    categories?: Partial<Record<CustomerNotificationCategory, boolean>>;
  }
): Promise<CustomerNotificationPreferences> {
  const db = await ensureNotifTables();
  const current = await getCustomerNotificationPreferences(userId);
  const nextChannels = {
    push: patch.channels?.push ?? current.channels.push,
    email: patch.channels?.email ?? current.channels.email,
    inApp: patch.channels?.inApp ?? current.channels.inApp
  };
  const nextCategories: Record<CustomerNotificationCategory, boolean> = {
    ...current.categories,
    ...(patch.categories ?? {})
  };
  // Essential security & payment alerts can NEVER be opted out
  for (const m of MANDATORY_CATEGORIES) nextCategories[m] = true;

  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO telebey_customer_notification_prefs
      (user_id, push_enabled, email_enabled, in_app_enabled, categories_json, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        push_enabled = excluded.push_enabled,
        email_enabled = excluded.email_enabled,
        in_app_enabled = excluded.in_app_enabled,
        categories_json = excluded.categories_json,
        updated_at = excluded.updated_at`,
    args: [userId, nextChannels.push ? 1 : 0, nextChannels.email ? 1 : 0, nextChannels.inApp ? 1 : 0, JSON.stringify(nextCategories), now]
  });

  return { userId, channels: nextChannels, categories: nextCategories, mandatoryCategories: MANDATORY_CATEGORIES, updatedAt: now };
}

export async function dispatchCustomerNotification(input: {
  userId: string;
  category: CustomerNotificationCategory;
  dedupKey: string;
  title: string;
  message: string;
}): Promise<{ deduplicated: boolean; skippedByPreference: boolean; notification: CustomerNotificationItem | null }> {
  const db = await ensureNotifTables();
  const key = input.dedupKey.trim();
  if (key.length < 4) throw new Error('dedupKey (>= 4 chars) is required.');

  const existing = await db.execute({
    sql: 'SELECT * FROM telebey_customer_notifications_log WHERE user_id = ? AND dedup_key = ?',
    args: [input.userId, key]
  });
  if (existing.rows[0]) {
    const r = existing.rows[0];
    return {
      deduplicated: true,
      skippedByPreference: false,
      notification: {
        id: String(r.id),
        userId: String(r.user_id),
        category: String(r.category) as CustomerNotificationCategory,
        dedupKey: String(r.dedup_key),
        title: String(r.title),
        message: String(r.message),
        channelsDispatched: JSON.parse(String(r.channels_json ?? '[]')) as string[],
        readAt: r.read_at ? String(r.read_at) : null,
        createdAt: String(r.created_at)
      }
    };
  }

  const prefs = await getCustomerNotificationPreferences(input.userId);
  const isMandatory = MANDATORY_CATEGORIES.includes(input.category);
  if (!isMandatory && !prefs.categories[input.category]) {
    return { deduplicated: false, skippedByPreference: true, notification: null };
  }

  const channelsDispatched: string[] = [];
  if (isMandatory || prefs.channels.inApp) channelsDispatched.push('in_app');
  if (isMandatory || prefs.channels.email) channelsDispatched.push('email');
  if (prefs.channels.push) channelsDispatched.push('push');

  const id = `cn_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO telebey_customer_notifications_log
      (id, user_id, category, dedup_key, title, message, channels_json, read_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    args: [id, input.userId, input.category, key, input.title.slice(0, 160), input.message.slice(0, 600), JSON.stringify(channelsDispatched), now]
  });

  return {
    deduplicated: false,
    skippedByPreference: false,
    notification: {
      id,
      userId: input.userId,
      category: input.category,
      dedupKey: key,
      title: input.title.slice(0, 160),
      message: input.message.slice(0, 600),
      channelsDispatched,
      readAt: null,
      createdAt: now
    }
  };
}

export async function listCustomerNotifications(userId: string, limit = 25): Promise<CustomerNotificationItem[]> {
  const db = await ensureNotifTables();
  const res = await db.execute({
    sql: 'SELECT * FROM telebey_customer_notifications_log WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
    args: [userId, Math.min(limit, 100)]
  });
  return res.rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    category: String(r.category) as CustomerNotificationCategory,
    dedupKey: String(r.dedup_key),
    title: String(r.title),
    message: String(r.message),
    channelsDispatched: JSON.parse(String(r.channels_json ?? '[]')) as string[],
    readAt: r.read_at ? String(r.read_at) : null,
    createdAt: String(r.created_at)
  }));
}
