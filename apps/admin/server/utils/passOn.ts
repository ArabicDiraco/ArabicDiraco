import { getHeader, getRequestURL, setResponseHeader, setResponseHeaders, setResponseStatus, type H3Event } from 'h3';

/**
 * The same address, written in one way only. Every letter can be written as a code too, and the other server reads those the same,
 * so a check on the address as it came in would miss some. A hidden slash or a way back up doesn't get through.
 */
export function plainPath(path: string): string {
  return path.split('/').map((part, i) => {
    let plain: string;
    try { plain = decodeURIComponent(part); } catch { plain = '..'; }
    // eslint-disable-next-line no-control-regex
    if (i ? !plain || /^\.+$/.test(plain) || /[\\/\x00-\x1f\x7f]/.test(plain) : plain) throw new Refusal(404, 'Not found.');
    return encodeURIComponent(plain);
  }).join('/');
}
/** What comes after `/api/telebey` and so on, with what is asked. */
export function restOf(event: H3Event, start: string): string {
  const url = getRequestURL(event);
  return plainPath(url.pathname.slice(start.length)) + url.search;
}

export const reads = (event: H3Event): boolean => event.method === 'GET' || event.method === 'HEAD';
const MB = 1024 * 1024;

/** The body in one piece. Stops reading when it gets too big, whatever the browser said about it. */
export async function wholeBody(event: H3Event, most = 30 * MB): Promise<Uint8Array | undefined> {
  if (reads(event)) return undefined;
  if (Number(getHeader(event, 'content-length') ?? 0) > most) throw new Refusal(413, 'That is too big.');
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of event.node.req) {
    size += (part as Buffer).length;
    if (size > most) throw new Refusal(413, 'That is too big.');
    parts.push(part as Buffer);
  }
  return size ? new Uint8Array(Buffer.concat(parts)) : undefined;
}

const KEPT = ['content-type', 'content-disposition', 'content-language', 'etag', 'last-modified', 'retry-after', 'x-request-id', 'x-total-count'];
/**
 * Gives the answer of another server to the page. It comes from our own address then, so it can't be a page itself: whatever is in
 * it, a browser runs nothing.
 */
export async function giveBack(event: H3Event, res: Response, name: string): Promise<unknown> {
  setResponseHeaders(event, { 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'; sandbox" });
  const type = res.headers.get('content-type') ?? '';
  const isFile = res.headers.has('content-disposition');
  if (res.status === 204 || res.status === 304) {
    setResponseStatus(event, res.status);
    return null;
  }
  if ((res.status >= 300 && res.status < 400) || (!isFile && !/^application\/(?:[\w.+-]*\+)?json\b/i.test(type) && !/^text\/(?:plain|csv)\b/i.test(type))) {
    setResponseStatus(event, res.status >= 400 ? res.status : 502);
    return { error: `${name} gave an unexpected answer.` };
  }
  setResponseStatus(event, res.status);
  for (const h of KEPT) {
    const value = res.headers.get(h);
    if (value) setResponseHeader(event, h, value);
  }
  return res.body ?? '';
}
