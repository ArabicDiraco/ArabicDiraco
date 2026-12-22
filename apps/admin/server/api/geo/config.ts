import { createError, defineEventHandler, getCookie, getQuery, readBody } from 'h3';
import {
  COUNTRY_NAMES,
  REGIONS,
  evaluateGeoPolicy,
  loadGeoConfig,
  saveGeoConfig,
  type GeoPolicyConfig,
} from '@arabicdiraco/geo-guard';

export default defineEventHandler(async (event) => {
  const token = getCookie(event, 'arabicdiraco_admin_token');
  if (!token) {
    throw createError({ statusCode: 401, data: { error: 'Sign in to Admin first.' } });
  }

  if (event.method === 'GET') {
    const config = loadGeoConfig();
    const query = getQuery(event);
    const simCountry = typeof query.simulate === 'string' ? query.simulate.trim().toUpperCase() : '';
    const simPath = typeof query.path === 'string' && query.path.trim() ? query.path.trim() : '/';
    const simulation = simCountry ? evaluateGeoPolicy(simCountry, simPath, 'GET', config) : null;

    return {
      config,
      regions: Object.keys(REGIONS),
      countries: COUNTRY_NAMES,
      simulation,
    };
  }

  if (event.method === 'PUT') {
    const body = (await readBody(event)) as Partial<GeoPolicyConfig>;
    const config = saveGeoConfig(body);
    return { config };
  }

  throw createError({ statusCode: 405, data: { error: 'Method not allowed.' } });
});
