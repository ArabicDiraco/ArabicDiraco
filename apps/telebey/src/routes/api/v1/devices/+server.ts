import type { RequestHandler } from './$types';
import { listMobileDevices, registerMobileDevice, removeMobileDevice, v1Error, v1Ok } from '$lib/server/apiV1';

/** iOS (APNs) & Android (FCM) mobile device & push notification token management. */
export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const devices = await listMobileDevices(user.id);
  return v1Ok(event, { devices }, 200, { 'cache-control': 'private, no-store' });
};

export const POST: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  try {
    const body = (await event.request.json()) as {
      deviceId?: string;
      platform: string;
      pushProvider?: string;
      pushToken?: string;
      deviceName?: string;
      osVersion?: string;
      appVersion?: string;
    };
    const device = await registerMobileDevice(user.id, body);
    return v1Ok(event, { device }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'VALIDATION_ERROR', err instanceof Error ? err.message : 'Invalid device payload.');
  }
};

export const DELETE: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const body = (await event.request.json().catch(() => ({}))) as { deviceId?: string };
  const deviceId = String(body.deviceId ?? event.url.searchParams.get('deviceId') ?? '').trim();
  if (!deviceId) return v1Error(event, 400, 'VALIDATION_ERROR', 'deviceId is required.');
  const removed = await removeMobileDevice(user.id, deviceId);
  if (!removed) return v1Error(event, 404, 'NOT_FOUND', 'Device not found.');
  return v1Ok(event, { removed: true, deviceId }, 200, { 'cache-control': 'private, no-store' });
};
