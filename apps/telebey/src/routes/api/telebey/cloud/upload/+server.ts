import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { filesOf, no, problem, SIGN_IN } from '$lib/server/cloudDoor';
import { getUserSpace, uploadCloudFile, type CloudFile } from '$lib/server/cloudStore';
import { TOO_MANY, tooManyBy } from '$lib/server/limit';

/** Whole files at once. The page sends them in pieces, see uploads/. */
export const POST: RequestHandler = async (event) => {
  const { user } = event.locals;
  if (!user) return no(SIGN_IN, 401);
  if (tooManyBy(user.id, 'cloud whole files', 200)) return no(TOO_MANY, 429);
  const got = await filesOf(event);
  if (!got?.files.length) return no('Choose a file first.');
  if (got.files.length > 25) return no('Send 25 files at a time at most.');

  const uploaded: CloudFile[] = [];
  const errors: { name: string; error: string }[] = [];
  for (const file of got.files) {
    try {
      uploaded.push(await uploadCloudFile(user, file, String(got.form.get('folderHash') ?? '0')));
    } catch (err) {
      errors.push({ name: file.name, error: (await problem(err).json()).error });
    }
  }
  return json({ uploaded, errors, space: await getUserSpace(user.id), error: uploaded.length ? undefined : errors[0].error }, { status: uploaded.length ? 201 : 400 });
};
