import { getQuery, readBody, type H3Event } from 'h3';
import {
  COUNTRY_NAMES,
  REGIONS,
  evaluateGeoPolicy,
  loadGeoConfig,
  saveGeoConfig,
  type GeoPolicyConfig,
} from '@arabicdiraco/geo-guard';

/** The rules that Telebey works with right now. It can run on another server than Admin, and then the copy here can be older. Null when it doesn't answer. */
async function rulesOfTelebey(event: H3Event): Promise<GeoPolicyConfig | null> {
  try {
    const res = await withKey(event, (token) => askTelebey(event, '/api/telebey/geo', { token, pass: passOf(event), wait: 5_000 }));
    const config = res.ok ? ((await res.json()) as { config?: GeoPolicyConfig }).config : undefined;
    return Array.isArray(config?.allowedRegisterCountries) ? config : null;
  } catch {
    return null;
  }
}

/** Sends the rules to Telebey's own copy. Returns whether it took them. */
async function sendToTelebey(event: H3Event, config: GeoPolicyConfig): Promise<boolean> {
  try {
    const res = await withKey(event, (token) => askTelebey(event, '/api/telebey/geo', { method: 'PUT', token, pass: passOf(event), body: jsonBody(config), wait: 10_000 }));
    return res.ok;
  } catch {
    return false;
  }
}

export default defineAdminHandler(async (event) => {
  await needAdmin(event);

  if (event.method === 'GET') {
    const theirs = await rulesOfTelebey(event);
    const config = theirs ?? loadGeoConfig();
    const query = getQuery(event);
    const simCountry = typeof query.simulate === 'string' ? query.simulate.trim().toUpperCase() : '';
    const simPath = typeof query.path === 'string' && query.path.trim() ? query.path.trim() : '/';
    const simulation = simCountry ? evaluateGeoPolicy(simCountry, simPath, 'GET', config) : null;

    return {
      config,
      telebey: !!theirs,
      regions: Object.keys(REGIONS),
      countries: COUNTRY_NAMES,
      simulation,
    };
  }

  if (event.method === 'PUT') {
    // Opening a country is as good as opening the door, so the second step has to be fresh.
    await needFresh(event);
    const body = (await readBody(event)) as Partial<GeoPolicyConfig>;
    // Whatever isn't in it stays the way Telebey has it.
    const config = saveGeoConfig({ ...(await rulesOfTelebey(event)), ...body });
    return { config, telebey: await sendToTelebey(event, config) };
  }

  throw new Refusal(405, 'This address doesn’t take that.');
});
