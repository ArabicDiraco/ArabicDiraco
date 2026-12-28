import { error } from '@sveltejs/kit';
import { ArabicDiracoApiError, type ArabicDiracoClient } from '@arabicdiraco/sdk';
import { simDetail, simInstruments } from '$lib/invest/simMarket';
import { apiConfigured } from '$lib/server/api';

/**
 * The practice market comes from the DIRACO API (simulated prices, simulated broker). It is kept apart from
 * /markets, which shows real market data, so a simulated price is never shown as a real one.
 * A website without an API has its own practice market, and the practice accounts stay in the visitors' browsers.
 */
export const PRACTICE_SYMBOL = /^[A-Z0-9][A-Z0-9.\-]{0,11}$/;

/** Turns an API failure into a page error a visitor understands. */
export function practiceError(err: unknown): never {
  if (err instanceof ArabicDiracoApiError) {
    if (err.statusCode === 404) throw error(404, 'This instrument is not in the practice market.');
    if (err.statusCode === 403) throw error(503, 'The practice market is switched off right now.');
  }
  throw error(503, 'The practice market is not available right now. Try again in a minute.');
}

export async function practiceInstruments(api: ArabicDiracoClient) {
  if (!apiConfigured()) return simInstruments();
  try {
    return await api.brokerage.instruments();
  } catch (err) {
    practiceError(err);
  }
}

export async function practiceInstrument(api: ArabicDiracoClient, symbol: string) {
  if (!apiConfigured()) return simDetail(symbol) ?? error(404, 'This instrument is not in the practice market.');
  try {
    return await api.brokerage.instrument(symbol, 265);
  } catch (err) {
    practiceError(err);
  }
}

/** What a visitor can do with practice accounts right now (see `$lib/invest/access`). */
export async function practiceAccess(locals: App.Locals): Promise<{
  access: import('$lib/invest/access').PracticeAccess;
  portfolio: import('@arabicdiraco/sdk').BrokeragePortfolio | null;
}> {
  if (!apiConfigured()) return { access: { state: 'device' }, portfolio: null };
  if (!locals.user) return { access: { state: 'signed-out' }, portfolio: null };
  if (!locals.accessToken)
    return {
      access: { state: 'no-api', note: locals.apiNote ?? null },
      portfolio: null
    };
  try {
    return {
      access: { state: 'ready' },
      portfolio: await locals.arabicdiraco.brokerage.portfolio()
    };
  } catch (err) {
    if (err instanceof ArabicDiracoApiError && err.statusCode === 404) return { access: { state: 'no-account' }, portfolio: null };
    if (err instanceof ArabicDiracoApiError && err.statusCode === 401)
      return {
        access: { state: 'no-api', note: 'SIGN_IN_AGAIN' },
        portfolio: null
      };
    throw error(503, 'Your practice account is not available right now. Try again in a minute.');
  }
}

/**
 * A refused practice action for the form: one message plus the API's per-field messages (the API's own wording,
 * which names no internals). 5xx and unknown failures get a generic message.
 */
export function practiceFailure(err: unknown): {
  status: number;
  message: string;
  fields: Record<string, string>;
} {
  if (err instanceof ArabicDiracoApiError) {
    const status = err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
    if (status === 401) return { status, message: 'Please sign in again.', fields: {} };
    if (status >= 500)
      return {
        status,
        message: 'That did not work right now. Try again in a minute.',
        fields: {}
      };
    const fields: Record<string, string> = {};
    if (err.details && typeof err.details === 'object') {
      for (const [key, value] of Object.entries(err.details)) {
        const text = (Array.isArray(value) ? value : [value]).find((v) => typeof v === 'string') as string | undefined;
        if (text) fields[key.charAt(0).toLowerCase() + key.slice(1)] = text;
      }
    }
    return {
      status,
      message: Object.values(fields)[0] || err.message || 'That was not accepted.',
      fields
    };
  }
  return {
    status: 503,
    message: 'That did not work right now. Try again in a minute.',
    fields: {}
  };
}

/** Positive number from a form field, or null. */
export function formNumber(value: FormDataEntryValue | null): number | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const n = Number(value.replace(/,/g, '').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}
