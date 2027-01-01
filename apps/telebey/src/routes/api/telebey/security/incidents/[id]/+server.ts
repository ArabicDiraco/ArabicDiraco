import { sign } from 'node:crypto';
import { json, type RequestHandler } from '@sveltejs/kit';
import { handleIncident, readIncident } from '$lib/server/incidents';
import { textOf } from '$lib/server/securityLog';
import { sorry } from '$lib/server/sorry';
import { publicPart, signingKey } from '$lib/server/vault';

const NO_STORE = { 'cache-control': 'no-store' };
const GONE = 'This incident isn’t there any more.';

async function read(id: number) {
  const found = await readIncident(id);
  if (!found) return null;
  return { ...found, lines: found.lines.map((l) => ({ ...l, text: l.event ? textOf(l.event.kind) : l.text })) };
}

/** `file` gives everything we have about it, signed, so somebody else can see later that nobody changed it. */
export const GET: RequestHandler = async ({ params, url }) => {
  const found = await read(Number(params.id));
  if (!found) return json({ error: GONE }, { status: 404 });
  if (!url.searchParams.has('file')) return json(found, { headers: NO_STORE });
  const text = JSON.stringify({ ...found, savedAt: new Date().toISOString() }, null, 1);
  const key = signingKey('evidence');
  const file = `${text}\n-----BEGIN SIGNATURE-----\nEd25519 ${publicPart(key)}\n${sign(null, Buffer.from(text), key).toString('base64url')}\n-----END SIGNATURE-----\n`;
  return new Response(file, { headers: { ...NO_STORE, 'content-type': 'text/plain; charset=utf-8', 'content-disposition': `attachment; filename="telebey-incident-${found.id}.txt"` } });
};

export const POST: RequestHandler = async ({ params, request, locals }) => {
  const id = Number(params.id);
  try {
    if (!(await handleIncident(id, locals.admin!.name, await request.json()))) return json({ error: GONE }, { status: 404 });
  } catch (err) {
    return sorry(err);
  }
  return json(await read(id), { headers: NO_STORE });
};
