import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { saveUpload } from '$lib/server/siteContent';
import { sorry } from '$lib/server/sorry';

/** Takes one picture or video as the raw request body. Admin only, see adminAccess.ts. */
export const POST: RequestHandler = async ({ request }) => {
  try {
    return json({ url: saveUpload(Buffer.from(await request.arrayBuffer())) }, { status: 201 });
  } catch (err) {
    if ((err as { status?: number })?.status === 413) return json({ error: 'That file is too big. Use one under 25 MB.' }, { status: 413 });
    return sorry(err, 'Upload failed.');
  }
};
