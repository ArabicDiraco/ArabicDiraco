import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, filesOf, keepUnlocked, no, problem, requestCookie } from '$lib/server/cloudDoor';
import { getPublicFileRequest, unlockFileRequest, uploadToFileRequest, type Sent } from '$lib/server/cloudDropbox';
import { TOO_MANY, tooMany, tooManyBy } from '$lib/server/limit';

export const GET: RequestHandler = async ({ params, cookies }) => {
  const info = await getPublicFileRequest(params.hash, cookies.get(requestCookie(params.hash)));
  return info ? json(info, { headers: { 'cache-control': 'no-store' } }) : no('This page isn’t there any more.', 404);
};

export const PUT: RequestHandler = async (event) => {
  const { hash } = event.params;
  const password = String((await bodyOf(event)).password ?? '');
  if (!password) return no('Type the password first.');
  if (tooMany(event, `cloud password ${hash}`, 10) || tooManyBy(hash, 'cloud password', 100)) return no(TOO_MANY, 429);
  const ticket = await unlockFileRequest(hash, password);
  if (!ticket) return no('That isn’t the right password.', 401);
  keepUnlocked(event, requestCookie(hash), ticket);
  return json({ ok: true });
};

/** Whole files at once. The page sends them in pieces. */
export const POST: RequestHandler = async (event) => {
  if (tooMany(event, 'cloud files', 600)) return no(TOO_MANY, 429);
  const got = await filesOf(event);
  if (!got?.files.length) return no('Choose a file first.');
  const { hash } = event.params;
  const uploaded: Sent[] = [];
  const errors: { name: string; error: string }[] = [];
  for (const file of got.files.slice(0, 25)) {
    try {
      uploaded.push(await uploadToFileRequest(hash, file, String(got.form.get('uploaderName') ?? ''), event.cookies.get(requestCookie(hash))));
    } catch (err) {
      errors.push({ name: file.name, error: (await problem(err).json()).error });
    }
  }
  return json({ uploaded, errors, error: uploaded.length ? undefined : errors[0].error }, { status: uploaded.length ? 201 : 400 });
};
