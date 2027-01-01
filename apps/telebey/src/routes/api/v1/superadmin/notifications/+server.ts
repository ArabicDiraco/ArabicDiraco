import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  acknowledgeAdminNotification,
  createAdminNotification,
  listAdminNotifications,
  type AdminNotification
} from '$lib/server/superadmin/governance';

/** GET /api/v1/superadmin/notifications — Centralized Super Admin Notification Center. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'system:audit')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Admin permission required.');
  }
  const items = await listAdminNotifications(50);
  const unreadCount = items.filter((i) => !i.acknowledged).length;
  return v1Ok(event, { unreadCount, count: items.length, notifications: items }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/superadmin/notifications — Publish priority alert or acknowledge notification. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'notifications:manage') && !canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires notifications:manage permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'create' | 'acknowledge';
    notificationId?: string;
    priority?: AdminNotification['priority'];
    category?: AdminNotification['category'];
    title?: string;
    message?: string;
    channels?: AdminNotification['channels'];
  };
  const actor = event.locals.admin?.name || event.locals.admin?.id || 'admin';

  if (body.action === 'acknowledge' && body.notificationId) {
    const ok = await acknowledgeAdminNotification(body.notificationId, actor);
    if (!ok) return v1Error(event, 404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
    return v1Ok(event, { acknowledged: true, notificationId: body.notificationId }, 200, { 'cache-control': 'private, no-store' });
  }

  if (!body.title || !body.message) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'title and message are required.');
  }
  const created = await createAdminNotification({
    priority: body.priority ?? 'P2',
    category: body.category ?? 'incident',
    title: body.title,
    message: body.message,
    channels: body.channels
  });
  return v1Ok(event, { notification: created }, 201, { 'cache-control': 'private, no-store' });
};
