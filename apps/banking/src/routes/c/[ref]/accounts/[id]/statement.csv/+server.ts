import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFor } from '$lib/server/load';
import { enc, toError } from '$lib/server/api';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Streams the API's CSV statement through this origin, so the download needs no token in the browser. */
export const GET: RequestHandler = async (event) => {
  const q = new URLSearchParams({ format: 'csv' });
  for (const k of ['from', 'to']) {
    const v = event.url.searchParams.get(k);
    if (v && DAY.test(v)) q.set(k, v);
  }
  const res = await apiFor(event).raw(`/api/v1/banking/customers/${enc(event.params.ref)}/accounts/${enc(event.params.id)}/statement?${q}`);
  if (!res.ok) {
    const e = toError(res.status, await res.text());
    error(e.status, { message: e.message, code: e.code });
  }
  const disposition = res.headers.get('content-disposition') ?? 'attachment; filename="statement.csv"';
  return new Response(res.body, {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': disposition, 'cache-control': 'no-store' }
  });
};
