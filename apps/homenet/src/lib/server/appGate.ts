import { json } from '@sveltejs/kit';
import { translate, type Lang } from '$lib/i18n';
import { pickText } from '$lib/siteSettings';
import { currentAppSettings } from './settingsStore';

/**
 * The gate between the phone app and HomeNet. Every request of the app comes through here, and Admin decides who gets
 * in: nobody while the app is closed, and no versions older than the one that is asked for.
 *
 * The app sends its version in `x-homenet-app`. That is not a secret and gives no rights; members are still known by
 * their own sign-in only.
 */
export const APP_HEADER = 'x-homenet-app';

const PREFIX = '/api/homenet/app';

/** Since the site was started: shows in Admin that the app is connected. */
const seen = { since: new Date().toISOString(), last: '', total: 0, builds: new Map<number, number>() };

const buildOf = (request: Request) => {
  const build = Number(request.headers.get(APP_HEADER));
  return Number.isInteger(build) && build > 0 && build < 1_000_000 ? build : 0;
};

const isApp = (routeId: string | null, request: Request) =>
  request.headers.has(APP_HEADER) || routeId === PREFIX || !!routeId?.startsWith(`${PREFIX}/`);

/** The answer for an app that may not come in, or null. */
export function checkAppGate(routeId: string | null, request: Request, lang: Lang): Response | null {
  if (!routeId?.startsWith('/api/homenet') || !isApp(routeId, request)) return null;
  const app = currentAppSettings();
  const build = buildOf(request);
  if (routeId === PREFIX) {
    seen.last = new Date().toISOString();
    seen.total++;
    if (seen.builds.has(build) || seen.builds.size < 50) seen.builds.set(build, (seen.builds.get(build) ?? 0) + 1);
  }
  const refuse = (status: number, code: string, error: string, extra = {}) =>
    json({ code, error, ...extra }, { status, headers: { 'cache-control': 'no-store' } });

  if (!app.open) {
    return refuse(503, 'APP_CLOSED', pickText(app.message, lang) || translate(lang, 'HomeNet is closed for a moment. Please come back soon.'));
  }
  if (build < app.minBuild) {
    return refuse(426, 'APP_UPDATE', translate(lang, 'There is a new version of HomeNet. Please update the app.'), {
      url: app.updateUrl
    });
  }
  // A part that is switched off in Admin is also closed for an app that still shows it.
  const starts = request.method === 'POST';
  if (
    (starts && !app.parts.place && routeId === `${PREFIX}/submit`) ||
    (starts && !app.parts.chat && routeId.startsWith(`${PREFIX}/me/chats`))
  ) {
    return refuse(403, 'APP_PART_OFF', translate(lang, 'This is not possible in the app at the moment.'));
  }
  return null;
}

export const appTraffic = () => ({
  since: seen.since,
  last: seen.last,
  total: seen.total,
  builds: [...seen.builds].sort(([a], [b]) => b - a).map(([build, count]) => ({ build, count }))
});
