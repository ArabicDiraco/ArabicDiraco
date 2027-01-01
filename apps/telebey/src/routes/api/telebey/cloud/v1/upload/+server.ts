import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { cloudKey, filesOf, NO_KEY, no, problem } from '$lib/server/cloudDoor';
import { uploadCloudFile } from '$lib/server/cloudStore';
import { TOO_MANY, tooManyBy } from '$lib/server/limit';

export const POST: RequestHandler = async (event) => {
  const user = await cloudKey(event);
  if (!user) return no(NO_KEY, 401);
  if (tooManyBy(user.id, 'cloud whole files', 200)) return no(TOO_MANY, 429);
  const got = await filesOf(event);
  if (!got?.files.length) return no('Send multipart/form-data with a file in it.');
  try {
    return json({ file: await uploadCloudFile(user, got.files[0], String(got.form.get('folderHash') ?? '0'), 'sdk') }, { status: 201 });
  } catch (err) {
    return problem(err);
  }
};
