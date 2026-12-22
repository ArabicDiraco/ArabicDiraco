import { createError, defineEventHandler, getCookie, getHeader, getRequestURL, readRawBody, setResponseHeader, setResponseStatus } from 'h3';

/** Photos come as forms, which HomeNet only takes from its own pages, so those travel as plain bytes. */
const bodyHeaders = (type = 'application/json') =>
  type.startsWith('multipart/form-data') ? { 'content-type': 'application/octet-stream', 'x-form-type': type } : { 'content-type': type };

/**
 * Passes requests on to HomeNet with the administrator's own access token.
 * HomeNet checks that token itself, so calling it directly without one does not work either.
 */
export default defineEventHandler(async (event) => {
  const token = getCookie(event, 'arabicdiraco_admin_token');
  if (!token) throw createError({ statusCode: 401, data: { error: 'Sign in to Admin first.' } });

  const segments = (event.context.params?.path || '').split('/').map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return '..';
    }
  });
  if (!segments.every((s) => /^[\w.-]+$/.test(s) && !/^\.+$/.test(s))) {
    throw createError({ statusCode: 404, data: { error: 'Not found.' } });
  }

  const base = (process.env.HOMENET_API_URL || 'http://localhost:3005').replace(/\/+$/, '');
  const method = event.method || 'GET';
  const body = method === 'GET' || method === 'HEAD' ? undefined : await readRawBody(event, false);

  let res: Response;
  try {
    res = await fetch(`${base}/api/homenet/${segments.join('/')}${getRequestURL(event).search}`, {
      method,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${token}`,
        ...(body ? bodyHeaders(getHeader(event, 'content-type')) : {}),
      },
      body: body ? new Uint8Array(body) : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw createError({ statusCode: 502, data: { error: 'HomeNet cannot be reached right now.' } });
  }

  setResponseStatus(event, res.status);
  setResponseHeader(event, 'cache-control', 'no-store');
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { error: 'HomeNet gave an unexpected answer.' };
  }
});
