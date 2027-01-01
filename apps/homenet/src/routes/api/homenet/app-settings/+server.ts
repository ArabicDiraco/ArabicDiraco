import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { APP_PARTS, defaultAppSettings, WELCOME_PAGES, type AppSettings } from '$lib/appSettings';
import { translate } from '$lib/i18n';
import { readBody } from '$lib/server/adminInput';
import { appTraffic } from '$lib/server/appGate';
import appTexts from '$lib/server/appTexts.json';
import { loadSettings, currentAppSettings, saveAppSettings } from '$lib/server/settingsStore';
import { SETTING_OPTIONS } from '$lib/siteSettings';

/** Everything about the phone app that Admin can change, and if the app is connected (Admin only). */
function answer(settings: AppSettings) {
  const arabic: Record<string, string> = appTexts;
  const own = (key: string) => {
    const ar = translate('ar', key);
    return { en: translate('en', key), ar: ar === key ? (arabic[key] ?? key) : ar };
  };
  return json(
    {
      settings,
      defaults: defaultAppSettings(),
      options: SETTING_OPTIONS,
      parts: Object.entries(APP_PARTS).map(([key, label]) => ({ key, label })),
      welcome: Object.fromEntries(
        Object.entries(WELCOME_PAGES).map(([id, page]) => [
          id,
          { label: page.label, title: own(page.title), text: own(page.text) }
        ])
      ),
      traffic: appTraffic()
    },
    { headers: { 'cache-control': 'no-store' } }
  );
}

export const GET: RequestHandler = async () => {
  await loadSettings(true);
  return answer(currentAppSettings());
};

export const PUT: RequestHandler = async ({ request }) => {
  const body = await readBody(request);
  if (!body) return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  return answer(await saveAppSettings(body));
};
