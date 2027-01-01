import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { filesOf, no, problem } from '$lib/server/cloudDoor';
import { getWirelessSessionByToken, uploadViaWirelessToken, type Sent } from '$lib/server/cloudDropbox';
import { TOO_MANY, tooMany } from '$lib/server/limit';

export const GET: RequestHandler = async ({ params }) => {
  const phone = await getWirelessSessionByToken(params.token);
  return phone ? json(phone, { headers: { 'cache-control': 'no-store' } }) : no('This code has ended. Make a new one on your computer.', 404);
};

/** Whole files at once. The page sends them in pieces. */
export const POST: RequestHandler = async (event) => {
  if (tooMany(event, 'cloud files', 600)) return no(TOO_MANY, 429);
  const got = await filesOf(event);
  if (!got?.files.length) return no('Choose a file first.');
  const uploaded: Sent[] = [];
  const errors: { name: string; error: string }[] = [];
  for (const file of got.files.slice(0, 25)) {
    try {
      uploaded.push(await uploadViaWirelessToken(event.params.token, file, String(got.form.get('device') ?? '')));
    } catch (err) {
      errors.push({ name: file.name, error: (await problem(err).json()).error });
    }
  }
  return json({ uploaded, errors, error: uploaded.length ? undefined : errors[0].error }, { status: uploaded.length ? 201 : 400 });
};
