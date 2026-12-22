import {
  createError,
  defineEventHandler,
  getCookie,
  getHeader,
  getRequestURL,
  readRawBody,
  setResponseHeader,
  setResponseStatus,
} from 'h3';

/**
 * Proxies Diraco Admin requests to the Telebey ApiGate & Open5GS Router backend
 * with the signed-in administrator's access token.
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

  const base = (process.env.TELEBEY_API_URL || 'http://localhost:3006').replace(/\/+$/, '');
  const method = event.method || 'GET';
  const body = method === 'GET' || method === 'HEAD' ? undefined : await readRawBody(event, false);

  let res: Response;
  try {
    res = await fetch(`${base}/api/telebey/${segments.join('/')}${getRequestURL(event).search}`, {
      method,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${token}`,
        ...(body ? { 'content-type': getHeader(event, 'content-type') || 'application/json' } : {}),
      },
      body: body ? new Uint8Array(body) : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw createError({ statusCode: 502, data: { error: 'Telebey ApiGate cannot be reached right now.' } });
  }

  setResponseStatus(event, res.status);
  setResponseHeader(event, 'cache-control', 'no-store');
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { error: 'Telebey ApiGate gave an unexpected answer.' };
  }
});
