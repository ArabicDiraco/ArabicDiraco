import { json } from '@sveltejs/kit';
import { loadGeoConfig } from '@arabicdiraco/geo-guard';
import type { RequestHandler } from './$types';
import { tellWaiting } from '$lib/server/waitlist';
import { sorry } from '$lib/server/sorry';

/** Emails everybody who waits for a country that has opened. */
export const POST: RequestHandler = async ({ request }) => {
  const country = String(((await request.json().catch(() => ({}))) as { country?: string }).country ?? '').toUpperCase();
  const geo = loadGeoConfig();
  if (geo.enabled && !geo.allowedRegisterCountries.includes(country)) return json({ error: 'Open this country first, under Geo & Country Rules.' }, { status: 409 });
  try {
    return json({ sending: await tellWaiting(country, 'admin') });
  } catch (err) {
    return sorry(err, 'Could not send these emails.', 409);
  }
};
