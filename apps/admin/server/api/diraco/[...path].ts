import { Readable } from 'node:stream';
import { getHeader, getRequestHeaders } from 'h3';

/** Everything the pages ask Arabic Diraco. Until now the browser did that itself, and for that a script had to be able to read the key. */
export default defineAdminHandler(async (event) => {
  // Big files go straight through instead of filling the memory of this server.
  const stream = !reads(event) && (/^multipart\//i.test(getHeader(event, 'content-type') ?? '') || Number(getHeader(event, 'content-length') ?? 0) > 5 * 1024 * 1024);
  const body = stream ? (Readable.toWeb(event.node.req) as unknown as BodyInit) : ((await wholeBody(event)) as BodyInit | undefined);
  const res = await askApi(event, restOf(event, '/api/diraco'), { method: event.method, headers: getRequestHeaders(event) as HeadersInit, body, stream });
  return giveBack(event, res, 'Arabic Diraco');
});
