import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { listNotices, readNotices, unreadNotices } from '$lib/server/notices';

export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const [items, unread] = await Promise.all([listNotices(user), unreadNotices(user)]);
  return v1Ok(event, { unread, count: items.length, notifications: items }, 200, { 'cache-control': 'private, no-store' });
};

export const PATCH: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  await readNotices(user);
  return v1Ok(event, { markedAllRead: true }, 200, { 'cache-control': 'private, no-store' });
};
