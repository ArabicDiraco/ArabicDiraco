import type { RequestHandler } from './$types';
import { bodyOf, cloudVisitor, no, problem, SIGN_IN } from '$lib/server/cloudDoor';
import { cloudZip } from '$lib/server/cloudZip';
import { TOO_MANY, tooMany, tooManyBy } from '$lib/server/limit';
import type { RequestEvent } from './$types';

async function zip(event: RequestEvent, link: string | null, want: { files: string[]; folders: string[] }): Promise<Response> {
  const visitor = cloudVisitor(event, link);
  if (!visitor.user && !visitor.link) return no(SIGN_IN, 401);
  if (tooMany(event, 'cloud zip', 40) || tooManyBy(visitor.user?.id ?? visitor.link!, 'cloud zip', 60)) return no(TOO_MANY, 429);
  try {
    return await cloudZip(visitor, want);
  } catch (err) {
    return problem(err);
  }
}

const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
const one = (value: string | null) => (value ? [value] : []);

export const GET: RequestHandler = (event) => {
  const q = event.url.searchParams;
  return zip(event, q.get('link'), { files: q.getAll('file'), folders: q.getAll('folder') });
};

export const POST: RequestHandler = async (event) => {
  const body = await bodyOf(event);
  return zip(event, one(typeof body.link === 'string' ? body.link : null)[0] ?? null, { files: list(body.fileHashes), folders: list(body.folderHashes) });
};
