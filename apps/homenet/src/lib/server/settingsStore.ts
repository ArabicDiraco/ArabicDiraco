import { setTexts, translationKeys, type Lang, type TextOverrides } from '$lib/i18n';
import { parseAppSettings, type AppSettings } from '$lib/appSettings';
import { parseSettings, type PublicSettings } from '$lib/siteSettings';
import appTexts from './appTexts.json';
import { dbClient, ensureHomeNetSchema } from './homenetStore';

/** Site settings, app settings and changed texts from Admin, kept in `homenet_settings` as JSON. */

const TTL = 5_000;
const TEXT_MAX = 2_000;

let current: PublicSettings = { ...parseSettings({}), texts: { en: {}, ar: {} } };
let app: AppSettings = parseAppSettings({});
let readAt = 0;
let reading: Promise<PublicSettings> | null = null;

/** Texts of the site, and those that only the phone app has. */
const isText = (key: string) => translationKeys().has(key) || Object.hasOwn(appTexts, key);

function parseJson(raw: unknown): unknown {
  try {
    return JSON.parse(String(raw));
  } catch {
    return {};
  }
}

function parseTexts(raw: unknown): TextOverrides {
  const read = (lang: Lang) => {
    const values = (raw as Record<string, unknown> | null)?.[lang];
    return Object.fromEntries(
      Object.entries(values && typeof values === 'object' ? values : {}).filter(
        ([key, value]) => isText(key) && typeof value === 'string' && value
      )
    ) as Record<string, string>;
  };
  return { en: read('en'), ar: read('ar') };
}

async function readAll(): Promise<PublicSettings> {
  await ensureHomeNetSchema();
  const res = await dbClient().execute('SELECT key, value FROM homenet_settings');
  const stored = Object.fromEntries(res.rows.map((r) => [String(r.key), parseJson(r.value)]));
  current = { ...parseSettings(stored.site ?? {}), texts: parseTexts(stored.texts) };
  app = parseAppSettings(stored.app ?? {});
  readAt = Date.now();
  setTexts(current.texts);
  return current;
}

/** Called for every request; reads the database at most once per few seconds. */
export async function loadSettings(fresh = false): Promise<PublicSettings> {
  if (!fresh && Date.now() - readAt < TTL) return current;
  reading ??= readAll()
    .catch((err) => {
      // The site keeps working with the last known settings.
      console.error('HomeNet settings could not be read', err);
      return current;
    })
    .finally(() => (reading = null));
  return reading;
}

/** The settings of the last read; `loadSettings` runs before every page. */
export function currentSettings(): PublicSettings {
  return current;
}

export function currentAppSettings(): AppSettings {
  return app;
}

async function write(key: 'site' | 'texts' | 'app', value: unknown): Promise<PublicSettings> {
  await ensureHomeNetSchema();
  await dbClient().execute({
    sql: `INSERT INTO homenet_settings (key, value, updated_at) VALUES (?, ?, ?)
          ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    args: [key, JSON.stringify(value), new Date().toISOString()]
  });
  return readAll();
}

export async function saveSettings(raw: unknown): Promise<PublicSettings> {
  return write('site', parseSettings(raw));
}

export async function saveAppSettings(raw: unknown): Promise<AppSettings> {
  await write('app', parseAppSettings(raw));
  return app;
}

/** Changes one text; an empty value brings back the site's own text. */
export async function saveText(key: string, values: Partial<Record<Lang, string>>): Promise<boolean> {
  if (!isText(key)) return false;
  const { texts } = await readAll();
  for (const lang of ['en', 'ar'] as const) {
    const value = values[lang];
    if (value === undefined) continue;
    const clean = value.trim().slice(0, TEXT_MAX);
    if (clean) texts[lang][key] = clean;
    else delete texts[lang][key];
  }
  await write('texts', texts);
  return true;
}
