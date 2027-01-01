import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from './$types';
import { v1Error } from '$lib/server/apiV1';
import { renderPrometheusMetrics } from '$lib/server/telemetry';

function hasValidScrapeToken(authHeader: string | null): boolean {
  const expected = (process.env.METRICS_SCRAPE_TOKEN ?? '').trim();
  if (!expected || !authHeader) return false;
  const given = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const a = Buffer.from(given, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}

/** Prometheus metrics scrape endpoint (requires Admin session OR METRICS_SCRAPE_TOKEN). */
export const GET: RequestHandler = async (event) => {
  const authorized = Boolean(event.locals.admin) || hasValidScrapeToken(event.request.headers.get('authorization'));
  if (!authorized) {
    return v1Error(event, 401, 'UNAUTHORIZED', 'Admin or METRICS_SCRAPE_TOKEN Bearer credentials required.');
  }
  return new Response(renderPrometheusMetrics(), {
    status: 200,
    headers: {
      'content-type': 'text/plain; version=0.0.4; charset=utf-8',
      'cache-control': 'no-store',
      'x-api-version': 'v1',
      'x-request-id': event.locals.requestId
    }
  });
};
