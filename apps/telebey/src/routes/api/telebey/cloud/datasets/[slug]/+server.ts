import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteCloudDataset, getCloudDataset, recordDatasetDownload, saveDatasetToCloudDrive } from '$lib/server/cloudCatalog';

export const GET: RequestHandler = async ({ params }) => {
  const dataset = await getCloudDataset(params.slug);
  if (!dataset) return json({ error: 'Dataset not found.' }, { status: 404 });
  return json({ dataset });
};

export const POST: RequestHandler = async ({ params, locals, request }) => {
  const body = (await request.json().catch(() => ({}))) as { action?: string; folderHash?: string };
  if (body.action === 'save-to-cloud') {
    const user = locals.user;
    if (!user) return json({ error: 'Please sign in to save to Telebey Cloud.' }, { status: 401 });
    try {
      const saved = await saveDatasetToCloudDrive(
        params.slug,
        { id: user.id, email: user.email, displayName: user.displayName, role: user.role },
        body.folderHash || '0'
      );
      return json({ ok: true, ...saved, message: `Saved ${saved.file.name} to Telebey Cloud.` });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Could not save to Telebey Cloud.' }, { status: 400 });
    }
  }

  const updated = await recordDatasetDownload(params.slug);
  if (!updated) return json({ error: 'Dataset not found.' }, { status: 404 });
  return json({ ok: true, dataset: updated });
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Please sign in first.' }, { status: 401 });
  try {
    const removed = await deleteCloudDataset(params.slug, {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role
    });
    if (!removed) return json({ error: 'Dataset not found.' }, { status: 404 });
    return json({ ok: true });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not delete dataset.' }, { status: 403 });
  }
};
