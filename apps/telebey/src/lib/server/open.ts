import { json, type RequestEvent } from '@sveltejs/kit';
import { loadGeoConfig } from '@arabicdiraco/geo-guard';
import { closedMessage } from './closedPage';

/** Null when this visitor is where we may sell. Otherwise the answer. */
export const notHere = ({ locals }: Pick<RequestEvent, 'locals'>): Response | null =>
  locals.market.open ? null : json({ error: closedMessage(locals.market.country, locals.lang, false), code: 'GEO_REGISTRATION_RESTRICTED' }, { status: 403 });

/** The countries where people can order from, by two letters. Null: all of them. */
export function sellsIn(): string[] | null {
  const geo = loadGeoConfig();
  return geo.enabled ? geo.allowedRegisterCountries : null;
}

/** Where somebody can ask for HomeNet: everywhere we sell, or without country rules the Emirates and wherever Admin added an area. */
export const homenetCountries = (areas: { country: string }[]): string[] => sellsIn() ?? [...new Set(['AE', ...areas.map((a) => a.country)])];
