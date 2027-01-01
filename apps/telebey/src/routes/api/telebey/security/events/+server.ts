import { json, type RequestHandler } from '@sveltejs/kit';
import { namesOf } from '$lib/server/incidents';
import { LEVELS, listEvents, textOf, type Level } from '$lib/server/securityLog';

const NO_STORE = { 'cache-control': 'no-store' };
const PAGE = 100;

/** The security log, the newest first. `file` gives a file with a line of JSON for each, for in another program. */
export const GET: RequestHandler = async ({ url }) => {
  const q = (name: string) => url.searchParams.get(name)?.trim().slice(0, 200) || undefined;
  const from = LEVELS.indexOf(q('level') as Level);
  const before = Number(q('before'));
  const filter = {
    kind: q('kind'), who: q('who'), address: q('address'), before: Number.isSafeInteger(before) && before > 0 ? before : undefined,
    levels: from > 0 ? LEVELS.slice(from) : undefined
  };
  if (url.searchParams.has('file')) {
    const lines = (await listEvents({ ...filter, limit: 10_000 })).map((e) => JSON.stringify(e)).join('\n');
    return new Response(`${lines}\n`, {
      headers: { ...NO_STORE, 'content-type': 'application/x-ndjson', 'content-disposition': `attachment; filename="telebey-security-${new Date().toISOString().slice(0, 10)}.jsonl"` }
    });
  }
  const found = await listEvents({ ...filter, limit: PAGE + 1 });
  const events = found.slice(0, PAGE).map((e) => ({ ...e, text: textOf(e.kind) }));
  return json({ events, more: found.length > PAGE, names: await namesOf(events.map((e) => e.who)) }, { headers: NO_STORE });
};
