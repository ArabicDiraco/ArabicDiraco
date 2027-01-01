import { json } from '@sveltejs/kit';
import { loadGeoConfig, saveGeoConfig, type GeoPolicyConfig } from '@arabicdiraco/geo-guard';
import type { RequestHandler } from './$types';
import { logAudit } from '$lib/server/telebeyStore';

/** The rules that this site works with. Admin shows these, because its own copy can be older. */
export const GET: RequestHandler = async () => json({ config: loadGeoConfig() });

/** Admin > Geo & Country Rules sends its rules here, because the site can run on another server than Admin. */
export const PUT: RequestHandler = async ({ request }) => {
  const rules = (await request.json().catch(() => null)) as Partial<GeoPolicyConfig> | null;
  if (!rules || !Array.isArray(rules.allowedRegisterCountries)) return json({ error: 'These are not country rules.' }, { status: 400 });
  const config = saveGeoConfig(rules);
  await logAudit('admin', 'EDIT_COUNTRIES', 'geo', `Orders from ${config.allowedRegisterCountries.join(', ') || 'nowhere'}`);
  return json({ config });
};
