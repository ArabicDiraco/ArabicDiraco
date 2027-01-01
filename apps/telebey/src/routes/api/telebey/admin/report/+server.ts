import { json, type RequestHandler } from '@sveltejs/kit';
import { readFrom } from '$lib/server/adminLink';
import { note } from '$lib/server/securityLog';

const KINDS = { wrong: 'admin.wrong-password', closed: 'admin.closed' } as const;

/** Admin's own server sees the password go wrong, and this site keeps the log. Only a signed question gets here, see adminAccess.ts. */
export const POST: RequestHandler = async (event) => {
  const body = (await event.request.json().catch(() => null)) as { what?: string; account?: string } | null;
  const kind = KINDS[body?.what as keyof typeof KINDS];
  if (!kind) return json({ error: 'That didn’t work.' }, { status: 400 });
  const { address } = readFrom(event);
  await note(kind, { who: String(body?.account ?? '').slice(0, 80), address });
  return json({ ok: true });
};
