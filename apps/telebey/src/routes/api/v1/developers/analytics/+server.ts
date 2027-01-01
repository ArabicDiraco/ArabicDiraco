import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { getDeveloperAnalytics } from '$lib/server/developers/devAnalyticsAndAi';
import { authenticateDevBearer, listDeveloperApps } from '$lib/server/developers/devApps';

/** GET /api/v1/developers/analytics — Real-time per-app or global API request, status & latency analytics. */
export const GET: RequestHandler = async (event) => {
  const isAdmin = canLocals(event.locals, 'system:metrics');
  const appIdParam = event.url.searchParams.get('appId');

  if (isAdmin) {
    const stats = await getDeveloperAnalytics(appIdParam);
    return v1Ok(event, stats, 200, { 'cache-control': 'private, no-store' });
  }

  // Support either OAuth developer Bearer token or signed-in developer session
  const devAuth = await authenticateDevBearer(event);
  if (devAuth.ok) {
    const stats = await getDeveloperAnalytics(devAuth.app.id);
    return v1Ok(event, stats, 200, { 'cache-control': 'private, no-store' });
  }

  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in or provide a developer Bearer token.');
  const apps = await listDeveloperApps(user.id);
  const target = appIdParam && apps.some((a) => a.id === appIdParam) ? appIdParam : apps[0]?.id ?? 'none';
  const stats = await getDeveloperAnalytics(target);
  return v1Ok(event, stats, 200, { 'cache-control': 'private, no-store' });
};
