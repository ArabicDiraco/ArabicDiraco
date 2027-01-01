import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { recordLine } from '$lib/server/simFlow';
import { ask, whoReports } from '$lib/server/supplier';
import { noteReport } from '$lib/server/supplier/settings';
import type { Supplier } from '$lib/server/supplier/types';
import { refreshSoon } from '$lib/server/sync';
import { wrongSeal } from '$lib/server/watch';

/** Every supplier reports changed lines here. The signature says who it is, and unsigned or badly signed calls change nothing. */
export const POST: RequestHandler = async (event) => {
  const { request } = event;
  const known = await whoReports();
  if (!known.length) return json({ error: 'No supplier is connected.' }, { status: 404 });
  const body = await request.text();
  let lines: ReturnType<Supplier['readWebhook']> = null;
  let from = '';
  try {
    for (const { id, supplier } of known) {
      from = id;
      if ((lines = supplier!.readWebhook(body, request.headers))) break;
    }
  } catch {
    await ask('webhook', '', async () => { throw new Error('A signed call could not be read.'); }, '', from);
    return json({ error: 'Could not read this.' }, { status: 400 });
  }
  if (!lines) {
    wrongSeal(event, 'the supplier');
    return json({ error: 'Bad signature.' }, { status: 401 });
  }
  void noteReport(from).catch((err) => console.error('[webhook]', err));
  if (!Array.isArray(lines)) {
    // Answer at once: the supplier only waits a few seconds. A line missed here is caught by the regular check.
    void lines.changed().then(refreshSoon).catch((err) => console.error('[webhook]', err));
    return json({ ok: true });
  }
  let saved = 0;
  for (const line of lines) if (await recordLine(line)) saved++;
  return json({ saved });
};
