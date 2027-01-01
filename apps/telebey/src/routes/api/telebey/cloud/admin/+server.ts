import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, problem, text } from '$lib/server/cloudDoor';
import { getCloudDropboxAdminExtras } from '$lib/server/cloudDropbox';
import { adminPerformCloudAction, getCloudAdminFull, updateCloudSettings } from '$lib/server/cloudStore';

export const GET: RequestHandler = async ({ url }) => {
  const [full, extras] = await Promise.all([getCloudAdminFull(url.searchParams.get('q') ?? ''), getCloudDropboxAdminExtras()]);
  return json({ ...full, extras });
};

const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : undefined);

export const PUT: RequestHandler = async (event) => {
  const body = await bodyOf(event);
  return json({
    settings: await updateCloudSettings({
      quotaBytes: body.quotaBytes === undefined ? undefined : Number(body.quotaBytes),
      maxFileBytes: body.maxFileBytes === undefined ? undefined : Number(body.maxFileBytes),
      allowedExtensions: list(body.allowedExtensions),
      blockedExtensions: list(body.blockedExtensions),
      doors: body.doors && typeof body.doors === 'object' ? body.doors : undefined
    })
  });
};

export const POST: RequestHandler = async (event) => {
  const body = await bodyOf(event);
  try {
    return json(
      await adminPerformCloudAction({
        action: String(body.action ?? ''),
        itemType: body.itemType === 'folder' ? 'folder' : 'file',
        hash: text(body.hash),
        userId: text(body.userId),
        userEmail: text(body.userEmail),
        reason: text(body.reason),
        keyId: text(body.keyId),
        blocked: body.blocked === true
      })
    );
  } catch (err) {
    return problem(err);
  }
};
