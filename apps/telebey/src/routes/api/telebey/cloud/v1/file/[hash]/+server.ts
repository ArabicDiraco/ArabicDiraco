import type { RequestHandler } from './$types';
import { cloudKey, NO_KEY, no } from '$lib/server/cloudDoor';
import { streamCloudFile } from '$lib/server/cloudStore';

export const GET: RequestHandler = async (event) => {
  const user = await cloudKey(event);
  if (!user) return no(NO_KEY, 401);
  const { params, request, url } = event;
  const response = await streamCloudFile(params.hash, {
    user,
    download: url.searchParams.get('download') !== '0',
    method: request.method,
    range: request.headers.get('range'),
    have: request.headers.get('if-none-match')
  });
  return response ?? no('That isn’t there any more, or it isn’t shared with you.', 404);
};
export const HEAD = GET;
