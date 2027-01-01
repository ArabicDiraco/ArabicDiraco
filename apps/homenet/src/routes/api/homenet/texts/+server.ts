import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ownTexts } from '$lib/i18n';
import { readBody } from '$lib/server/adminInput';
import appTexts from '$lib/server/appTexts.json';
import { loadSettings, saveText } from '$lib/server/settingsStore';

/** Every fixed text of the site and the phone app in both languages, with the changes made in Admin (Admin only). */
export const GET: RequestHandler = async () => {
  const { texts } = await loadSettings(true);
  const inApp = Object.entries(appTexts).map(([key, ar]) => ({ key, en: key, ar, app: true }));
  const items = [...ownTexts().map((item) => ({ ...item, app: false })), ...inApp].map((item) => ({
    ...item,
    changed: { en: texts.en[item.key] ?? '', ar: texts.ar[item.key] ?? '' }
  }));
  return json({ items, total: items.length }, { headers: { 'cache-control': 'no-store' } });
};

export const PUT: RequestHandler = async ({ request }) => {
  const body = await readBody(request);
  const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
  if (typeof body?.key !== 'string' || !(await saveText(body.key, { en: text(body.en), ar: text(body.ar) }))) {
    return json({ error: 'This text does not exist.' }, { status: 400 });
  }
  return json({ ok: true });
};
