import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import {
  dispatchCustomerNotification,
  getCustomerNotificationPreferences,
  listCustomerNotifications,
  updateCustomerNotificationPreferences,
  type CustomerNotificationCategory
} from '$lib/server/customer/notificationPrefs';

/** GET /api/v1/customer/notifications — Customer notification preferences & deduplicated alert history. */
export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const [preferences, notifications] = await Promise.all([
    getCustomerNotificationPreferences(user.id),
    listCustomerNotifications(user.id, 30)
  ]);
  return v1Ok(event, { preferences, count: notifications.length, notifications }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/customer/notifications — Update non-essential notification preferences or dispatch deduplicated event. */
export const POST: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'preferences' | 'dispatch';
    channels?: Partial<{ push: boolean; email: boolean; inApp: boolean }>;
    categories?: Partial<Record<CustomerNotificationCategory, boolean>>;
    category?: CustomerNotificationCategory;
    dedupKey?: string;
    title?: string;
    message?: string;
  };

  if (body.action === 'dispatch') {
    if (!body.category || !body.dedupKey || !body.title || !body.message) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'category, dedupKey, title, and message are required for dispatch.');
    }
    const result = await dispatchCustomerNotification({
      userId: user.id,
      category: body.category,
      dedupKey: body.dedupKey,
      title: body.title,
      message: body.message
    });
    return v1Ok(event, result, result.deduplicated ? 200 : 201, { 'cache-control': 'private, no-store' });
  }

  const preferences = await updateCustomerNotificationPreferences(user.id, {
    channels: body.channels,
    categories: body.categories
  });
  return v1Ok(event, { preferences }, 200, { 'cache-control': 'private, no-store' });
};
