import { json } from '@sveltejs/kit';
import { countryDisplayName, loadGeoConfig } from '@arabicdiraco/geo-guard';
import type { RequestHandler } from './$types';
import { getCompany } from '$lib/server/company';
import { goLiveChecks } from '$lib/server/goLive';
import { mailOn } from '$lib/server/mail';
import { waitingPerCountry } from '$lib/server/waitlist';

/** Everything on Admin > Go live. */
export const GET: RequestHandler = async () => {
  const [checks, company, waiting] = await Promise.all([goLiveChecks(), getCompany(), waitingPerCountry()]);
  const geo = loadGeoConfig();
  return json({
    checks,
    company,
    mailOn: mailOn(),
    waiting: waiting.map((w) => ({ ...w, name: countryDisplayName(w.country), open: !geo.enabled || geo.allowedRegisterCountries.includes(w.country) }))
  });
};
