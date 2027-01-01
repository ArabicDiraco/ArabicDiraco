import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { translate } from '$lib/i18n';
import { readBody } from '$lib/server/adminInput';
import { loadSettings, saveSettings } from '$lib/server/settingsStore';
import { CARD_TEXTS, defaultSettings, MAX_CARDS, MAX_MENU, MENU_TEXTS, SETTING_OPTIONS, type SiteSettings } from '$lib/siteSettings';

/** The look and menu of the site, with the choices Admin offers (Admin only). */
function answer(settings: SiteSettings) {
  const { style, colors, bannerImage, title, logo, menu, cards, family } = settings;
  const both = (key: string) => (key ? { en: translate('en', key), ar: translate('ar', key) } : { en: '', ar: '' });
  return json(
    {
      settings: { style, colors, bannerImage, title, logo, menu, cards, family },
      defaults: defaultSettings(),
      options: SETTING_OPTIONS,
      limits: { menu: MAX_MENU, cards: MAX_CARDS },
      own: {
        menu: Object.fromEntries(Object.entries(MENU_TEXTS).map(([id, key]) => [id, both(key)])),
        cards: Object.fromEntries(
          Object.entries(CARD_TEXTS).map(([id, { title, text }]) => [id, { title: both(title), text: both(text) }])
        )
      }
    },
    { headers: { 'cache-control': 'no-store' } }
  );
}

export const GET: RequestHandler = async () => answer(await loadSettings(true));

export const PUT: RequestHandler = async ({ request }) => {
  const body = await readBody(request);
  if (!body) return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  return answer(await saveSettings(body));
};
