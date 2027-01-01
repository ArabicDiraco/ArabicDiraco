import type { RequestHandler } from './$types';
import { cloudVisitor, no } from '$lib/server/cloudDoor';
import { streamCloudFile } from '$lib/server/cloudStore';

/** For members, people it is shared with, and visitors who bring a link: ?link=… */
export const GET: RequestHandler = async (event) => {
  const { params, request, url } = event;
  const response = await streamCloudFile(params.hash, {
    ...cloudVisitor(event, url.searchParams.get('link')),
    download: url.searchParams.get('download') === '1',
    method: request.method,
    range: request.headers.get('range'),
    have: request.headers.get('if-none-match')
  });
  // The same answer for "not there" and "not yours", so nobody can find out which files exist.
  return response ?? no('That isn’t there any more, or it isn’t shared with you.', 404);
};
export const HEAD = GET;
