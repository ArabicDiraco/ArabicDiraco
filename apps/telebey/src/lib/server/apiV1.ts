import { randomBytes } from 'node:crypto';
import { json, type RequestEvent } from '@sveltejs/kit';
import { getDb } from './telebeyStore';

/**
 * Unified /api/v1/* response envelope, error standardizer,
 * and mobile (iOS / Android) device + push notification token registry.
 */

export function requestIdOf(event: RequestEvent): string {
  return event.locals.requestId || 'req_unknown';
}

export function v1Ok<T>(event: RequestEvent, data: T, status = 200, extraHeaders?: Record<string, string>) {
  return json(
    {
      ok: true,
      data,
      meta: {
        version: 'v1',
        requestId: requestIdOf(event),
        timestamp: new Date().toISOString()
      }
    },
    {
      status,
      headers: {
        'x-api-version': 'v1',
        'x-request-id': requestIdOf(event),
        ...extraHeaders
      }
    }
  );
}

export function v1Error(
  event: RequestEvent,
  status: number,
  code: string,
  message: string,
  details?: Record<string, unknown>
) {
  return json(
    {
      ok: false,
      error: {
        code,
        message,
        requestId: requestIdOf(event),
        ...(details ? { details } : {})
      }
    },
    {
      status,
      headers: {
        'cache-control': 'no-store',
        'x-api-version': 'v1',
        'x-request-id': requestIdOf(event)
      }
    }
  );
}

// ─── Mobile Device & Push Token Registry (iOS APNs & Android FCM) ────────────

export interface MobileDevice {
  id: string;
  userId: string;
  platform: 'ios' | 'android';
  pushProvider: 'apns' | 'fcm' | 'none';
  deviceName: string;
  osVersion: string;
  appVersion: string;
  hasPushToken: boolean;
  lastSeenAt: string;
  createdAt: string;
}

let devicesReady: Promise<unknown> | null = null;

async function ensureDevicesTable() {
  const db = await getDb();
  devicesReady ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_mobile_devices (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          platform TEXT NOT NULL,
          push_provider TEXT NOT NULL DEFAULT 'none',
          push_token TEXT NOT NULL DEFAULT '',
          device_name TEXT NOT NULL DEFAULT '',
          os_version TEXT NOT NULL DEFAULT '',
          app_version TEXT NOT NULL DEFAULT '',
          last_seen_at TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_mobile_devices_user ON telebey_mobile_devices (user_id, last_seen_at DESC)'
      ],
      'write'
    )
    .catch((err) => {
      devicesReady = null;
      throw err;
    });
  await devicesReady;
  return db;
}

export async function registerMobileDevice(
  userId: string,
  input: {
    deviceId?: string;
    platform: string;
    pushProvider?: string;
    pushToken?: string;
    deviceName?: string;
    osVersion?: string;
    appVersion?: string;
  }
): Promise<MobileDevice> {
  const platform = input.platform === 'ios' || input.platform === 'android' ? input.platform : null;
  if (!platform) throw new Error('platform must be "ios" or "android".');

  const pushProvider =
    input.pushProvider === 'apns' || input.pushProvider === 'fcm' || input.pushProvider === 'none'
      ? input.pushProvider
      : input.pushToken
        ? platform === 'ios'
          ? 'apns'
          : 'fcm'
        : 'none';

  const pushToken = String(input.pushToken ?? '').trim().slice(0, 512);
  const deviceName = String(input.deviceName ?? '').trim().slice(0, 120) || (platform === 'ios' ? 'iPhone' : 'Android Device');
  const osVersion = String(input.osVersion ?? '').trim().slice(0, 40);
  const appVersion = String(input.appVersion ?? '').trim().slice(0, 40);
  const id = String(input.deviceId ?? '').trim().replace(/[^A-Za-z0-9._-]/g, '').slice(0, 80) || `dev_${randomBytes(8).toString('hex')}`;
  const now = new Date().toISOString();

  const db = await ensureDevicesTable();
  const existing = await db.execute({
    sql: 'SELECT id, created_at FROM telebey_mobile_devices WHERE id = ? AND user_id = ?',
    args: [id, userId]
  });

  if (existing.rows.length > 0) {
    await db.execute({
      sql: `UPDATE telebey_mobile_devices
            SET platform = ?, push_provider = ?, push_token = ?, device_name = ?, os_version = ?, app_version = ?, last_seen_at = ?
            WHERE id = ? AND user_id = ?`,
      args: [platform, pushProvider, pushToken, deviceName, osVersion, appVersion, now, id, userId]
    });
    return {
      id,
      userId,
      platform,
      pushProvider,
      deviceName,
      osVersion,
      appVersion,
      hasPushToken: pushToken.length > 0,
      lastSeenAt: now,
      createdAt: String(existing.rows[0].created_at)
    };
  }

  await db.execute({
    sql: `INSERT INTO telebey_mobile_devices
      (id, user_id, platform, push_provider, push_token, device_name, os_version, app_version, last_seen_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, userId, platform, pushProvider, pushToken, deviceName, osVersion, appVersion, now, now]
  });

  return {
    id,
    userId,
    platform,
    pushProvider,
    deviceName,
    osVersion,
    appVersion,
    hasPushToken: pushToken.length > 0,
    lastSeenAt: now,
    createdAt: now
  };
}

export async function listMobileDevices(userId: string): Promise<MobileDevice[]> {
  const db = await ensureDevicesTable();
  const res = await db.execute({
    sql: 'SELECT id, user_id, platform, push_provider, push_token, device_name, os_version, app_version, last_seen_at, created_at FROM telebey_mobile_devices WHERE user_id = ? ORDER BY last_seen_at DESC',
    args: [userId]
  });
  return res.rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    platform: String(r.platform) as 'ios' | 'android',
    pushProvider: String(r.push_provider) as 'apns' | 'fcm' | 'none',
    deviceName: String(r.device_name),
    osVersion: String(r.os_version),
    appVersion: String(r.app_version),
    hasPushToken: String(r.push_token ?? '').length > 0,
    lastSeenAt: String(r.last_seen_at),
    createdAt: String(r.created_at)
  }));
}

export async function removeMobileDevice(userId: string, deviceId: string): Promise<boolean> {
  const db = await ensureDevicesTable();
  const res = await db.execute({
    sql: 'DELETE FROM telebey_mobile_devices WHERE id = ? AND user_id = ?',
    args: [deviceId, userId]
  });
  return res.rowsAffected > 0;
}
